import type { ExportFormat, Line, Project, RecentEntry } from '../../../shared/types'
import { createEmptyProject, isProject } from '../../../shared/types'
import { EXPORT_EXT, generateFile } from '../../../core/exporters'
import { linesFromPlainText, parseImported, parseLyricJson } from '../../../core/parsers'
import { audioEngine } from '../../../core/audio-engine'
import { normalizeProject, useProjectStore } from '../store/project'
import { useTransportStore } from '../store/transport'
import { useUiStore } from '../store/ui'
import { api } from './api'
import { loadAudioPath } from './audio-actions'
import { baseName, dirName, fileName, joinPath, mediaUrl, safeFileName } from './media'

export function projectJson(): string {
  const project = useProjectStore.getState().project
  const payload: Project = {
    ...project,
    meta: { ...project.meta, updatedAt: new Date().toISOString() }
  }
  return JSON.stringify(payload, null, 2)
}

export async function refreshRecent(): Promise<void> {
  try {
    const list = await api.recent.list()
    useUiStore.getState().setRecent(list)
  } catch {
    useUiStore.getState().setRecent([])
  }
}

export async function saveProject(saveAs = false): Promise<boolean> {
  const store = useProjectStore.getState()
  const content = projectJson()
  const defaultName = safeFileName(
    store.project.meta.title || store.project.audio.name || 'lyricsync'
  )
  const res =
    saveAs || !store.filePath
      ? await api.dialog.saveProjectAs({
          content,
          defaultName,
          ext: 'lsproj'
        })
      : await api.dialog.saveProject({
          content,
          defaultName,
          ext: 'lsproj',
          path: store.filePath
        })

  if (res.canceled || !res.path) return false
  store.markSaved(res.path)
  await api.autosave.clear().catch(() => {})
  useUiStore.getState().setLastAutosaveAt(null)
  await refreshRecent()
  const target = res.path
  useUiStore.getState().toast('Proyecto guardado', 'success', {
    label: 'Mostrar en carpeta',
    run: () => void api.shell.showItem(target)
  })
  return true
}

export async function confirmUnsaved(action: string): Promise<boolean> {
  if (!useProjectStore.getState().dirty) return true
  const choice = await useUiStore.getState().requestUnsaved(action)
  if (choice === 'cancel') return false
  if (choice === 'discard') {
    await api.autosave.clear().catch(() => {})
    useUiStore.getState().setLastAutosaveAt(null)
    return true
  }
  return saveProject(false)
}

function looksLikeProject(data: unknown): data is Project {
  return isProject(data)
}

export function applyProject(project: Project, path: string | null): void {
  const normalized = normalizeProject(project)
  useProjectStore.getState().setProject(normalized, path)
  useTransportStore.getState().reset()
  useUiStore.getState().clearSelection()
  useUiStore.getState().setActiveLine(null)

  if (!normalized.audio.path) return
  const audioPath = normalized.audio.path
  const audioName = normalized.audio.name || baseName(audioPath)

  const probe = (candidate: string): Promise<boolean> =>
    fetch(mediaUrl(candidate), { method: 'HEAD' })
      .then(res => res.ok)
      .catch(() => false)

  void (async () => {
    if (await probe(audioPath)) {
      loadAudioPath(audioPath, audioName)
      return
    }
    if (path) {
      const candidate = joinPath(dirName(path), fileName(audioPath))
      if (candidate !== audioPath && (await probe(candidate))) {
        loadAudioPath(candidate, audioName)
        useUiStore.getState().toast('Audio reenlazado junto al proyecto', 'success')
        return
      }
    }
    useTransportStore.getState().setAudioInfo(audioPath, audioName, 0)
    useUiStore.getState().setMissingAudio({ path: audioPath, name: audioName })
    useUiStore.getState().openDialog('audioMissing')
  })()
}

export async function relinkAudio(): Promise<void> {
  const res = await api.dialog.openAudio()
  if (!res) return
  loadAudioPath(res.path, res.name)
  useUiStore.getState().setMissingAudio(null)
  useUiStore.getState().closeDialog('audioMissing')
  useUiStore.getState().toast('Audio reenlazado: ' + res.name, 'success')
}

export function removeProjectAudio(): void {
  audioEngine.unload()
  useProjectStore.getState().setAudio({ path: null, name: '', durationMs: 0 })
  useTransportStore.getState().reset()
  useUiStore.getState().setMissingAudio(null)
  useUiStore.getState().closeDialog('audioMissing')
  useUiStore.getState().toast('Audio quitado del proyecto')
}

export function dismissMissingAudio(): void {
  useUiStore.getState().setMissingAudio(null)
  useUiStore.getState().closeDialog('audioMissing')
}

export async function openProject(): Promise<void> {
  const res = await api.dialog.openProject()
  if (!res) return
  if (!(await confirmUnsaved('abrir otro proyecto'))) return
  await applyProjectFile(res.path, res.content)
}

export async function openProjectPath(path: string): Promise<void> {
  const res = await api.dialog.openProjectPath(path)
  if (!res) {
    useUiStore.getState().toast('No se pudo abrir ' + baseName(path), 'error')
    return
  }
  if (!(await confirmUnsaved('abrir otro proyecto'))) return
  await applyProjectFile(res.path, res.content)
}

export async function openDroppedProject(
  path: string | null,
  content: string
): Promise<void> {
  try {
    const data = JSON.parse(content) as unknown
    const isLyricJson =
      Array.isArray(data) ||
      (data &&
        typeof data === 'object' &&
        Array.isArray((data as { lines?: unknown }).lines))
    if (!looksLikeProject(data) && !isLyricJson) {
      useUiStore.getState().toast('Archivo de proyecto invalido', 'error')
      return
    }
  } catch {
    useUiStore.getState().toast('Archivo de proyecto invalido', 'error')
    return
  }
  if (!(await confirmUnsaved('abrir otro proyecto'))) return
  await applyProjectFile(path, content)
}

async function applyProjectFile(path: string | null, content: string): Promise<boolean> {
  try {
    const data = JSON.parse(content) as unknown
    if (looksLikeProject(data)) {
      applyProject(data, path)
      await api.autosave.clear().catch(() => {})
      useUiStore.getState().setLastAutosaveAt(null)
      if (path) {
        await api.recent.add({ path, name: baseName(path) })
        await refreshRecent()
      }
      useUiStore.getState().toast('Proyecto abierto', 'success')
      return true
    }
    if (
      Array.isArray(data) ||
      (data && typeof data === 'object' && Array.isArray((data as { lines?: unknown }).lines))
    ) {
      const lines = parseLyricJson(content)
      const project = { ...createEmptyProject(), lines }
      useProjectStore.getState().setProject(project, path)
      await api.autosave.clear().catch(() => {})
      useUiStore.getState().setLastAutosaveAt(null)
      useUiStore.getState().toast('Letra importada desde JSON', 'success')
      return true
    }
    throw new Error('Formato desconocido')
  } catch {
    useUiStore.getState().toast('Archivo de proyecto invalido', 'error')
    return false
  }
}

export async function openRecentProject(entry: RecentEntry): Promise<void> {
  const res = await api.dialog.openProjectPath(entry.path)
  if (!res) {
    await api.recent.remove(entry.path).catch(() => {})
    await refreshRecent()
    useUiStore
      .getState()
      .toast('No se pudo abrir ' + (entry.name || baseName(entry.path)), 'error')
    return
  }
  if (!(await confirmUnsaved('abrir otro proyecto'))) return
  await applyProjectFile(res.path, res.content)
}

export async function removeRecent(path: string): Promise<void> {
  await api.recent.remove(path).catch(() => {})
  await refreshRecent()
}

export async function clearRecent(): Promise<void> {
  await api.recent.clear().catch(() => {})
  await refreshRecent()
}

export async function openSampleProject(): Promise<void> {
  const path = await api.demo.create()
  if (!path) {
    useUiStore.getState().toast('No se pudo crear el proyecto de ejemplo', 'error')
    return
  }
  if (!(await confirmUnsaved('abrir el proyecto de ejemplo'))) return
  const res = await api.dialog.openProjectPath(path)
  if (!res) {
    useUiStore.getState().toast('No se pudo abrir el proyecto de ejemplo', 'error')
    return
  }
  await applyProjectFile(res.path, res.content)
}

export async function showProjectInFolder(): Promise<void> {
  const path = useProjectStore.getState().filePath
  if (!path) return
  await api.shell.showItem(path)
}

export async function newProject(): Promise<void> {
  if (!(await confirmUnsaved('crear un proyecto nuevo'))) return
  const store = useProjectStore.getState()
  audioEngine.unload()
  store.reset()
  await api.autosave.clear().catch(() => {})
  useUiStore.getState().setLastAutosaveAt(null)
  useTransportStore.getState().reset()
  useUiStore.getState().clearSelection()
  useUiStore.getState().setActiveLine(null)
  api.autosave.clear().catch(() => {})
  useUiStore.getState().toast('Proyecto nuevo')
}

export function applyImportedLines(lines: Line[], source: string): boolean {
  if (!lines.length) {
    useUiStore.getState().toast('No se encontraron lineas validas', 'error')
    return false
  }
  useProjectStore.getState().importLines(lines)
  useUiStore.getState().clearSelection()
  useUiStore.getState().setActiveLine(null)
  useUiStore.getState().toast(lines.length + ' lineas importadas (' + source + ')', 'success')
  return true
}

export async function importPlainText(text: string): Promise<boolean> {
  const lines = linesFromPlainText(text)
  if (!lines.length) {
    useUiStore.getState().toast('No se encontraron lineas validas', 'error')
    return false
  }
  if (!(await confirmUnsaved('reemplazar la letra actual'))) return false
  return applyImportedLines(lines, 'texto')
}

export async function importLyricsDialog(): Promise<boolean> {
  const res = await api.dialog.openLyrics()
  if (!res) return false
  const ext = (res.name.split('.').pop() || '').toLowerCase()
  const fmt = ext === 'txt' ? 'txt' : ext
  let lines: Line[]
  if (fmt === 'txt') {
    lines = linesFromPlainText(res.content)
  } else {
    try {
      lines = parseImported(
        fmt,
        res.content,
        useProjectStore.getState().project.opts.defaultDuration
      )
    } catch {
      useUiStore.getState().toast('Archivo invalido: .' + fmt, 'error')
      return false
    }
  }
  if (!lines.length) {
    useUiStore.getState().toast('No se encontraron lineas validas', 'error')
    return false
  }
  if (!(await confirmUnsaved('reemplazar la letra actual'))) return false
  return applyImportedLines(lines, fmt === 'txt' ? 'txt' : '.' + fmt)
}

export async function exportLyrics(
  format: ExportFormat,
  onlySynced: boolean,
  includeWords: boolean
): Promise<boolean> {
  const project = useProjectStore.getState().project
  if (!project.lines.length) {
    useUiStore.getState().toast('No hay letra para exportar', 'error')
    return false
  }
  const content = generateFile(format, {
    lines: project.lines,
    onlySynced,
    includeWords,
    offset: project.opts.globalOffset,
    defaultDuration: project.opts.defaultDuration
  })
  const ext = EXPORT_EXT[format]
  const defaultName = safeFileName(project.meta.title || project.audio.name || 'lyrics')
  const res = await api.dialog.saveExport({ content, defaultName, ext })
  if (res.canceled || !res.path) return false
  const target = res.path
  useUiStore.getState().toast('Exportado ' + format.toUpperCase(), 'success', {
    label: 'Mostrar en carpeta',
    run: () => void api.shell.showItem(target)
  })
  return true
}

export async function copySrt(): Promise<void> {
  const project = useProjectStore.getState().project
  const content = generateFile('srt', {
    lines: project.lines,
    includeWords: true,
    offset: project.opts.globalOffset,
    defaultDuration: project.opts.defaultDuration
  })
  try {
    await navigator.clipboard.writeText(content)
    useUiStore.getState().toast('SRT copiado al portapapeles', 'success')
  } catch {
    useUiStore.getState().toast('No se pudo copiar', 'error')
  }
}

export function applyRecovery(project: Project): void {
  applyProject(project, null)
  // La sesion recuperada aun no vive en ningun archivo: marcar como pendiente.
  useProjectStore.getState().setDirty(true)
  useUiStore.getState().closeDialog('recovery')
  useUiStore.getState().setRecoveryProject(null)
  useUiStore.getState().toast('Sesion recuperada', 'success')
}
