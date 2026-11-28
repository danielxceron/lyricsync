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
import { baseName, mediaUrl, safeFileName } from './media'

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

export async function saveProject(saveAs = false): Promise<void> {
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

  if (res.canceled || !res.path) return
  store.markSaved(res.path)
  await api.autosave.clear().catch(() => {})
  await refreshRecent()
  useUiStore.getState().toast('Proyecto guardado', 'success')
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

  if (normalized.audio.path) {
    const path_ = normalized.audio.path
    fetch(mediaUrl(path_), { method: 'HEAD' })
      .then(res => {
        if (res.ok) {
          loadAudioPath(path_, normalized.audio.name || baseName(path_))
        } else {
          useTransportStore
            .getState()
            .setAudioInfo(path_, normalized.audio.name || baseName(path_), 0)
          useUiStore
            .getState()
            .toast('No se encontro el audio del proyecto: ' + path_, 'error')
        }
      })
      .catch(() => {
        useUiStore.getState().toast('No se pudo abrir el audio del proyecto', 'error')
      })
  }
}

export async function openProject(): Promise<void> {
  const res = await api.dialog.openProject()
  if (!res) return
  await applyProjectFile(res.path, res.content)
}

async function applyProjectFile(path: string, content: string): Promise<boolean> {
  try {
    const data = JSON.parse(content) as unknown
    if (looksLikeProject(data)) {
      applyProject(data, path)
      await api.autosave.clear().catch(() => {})
      await api.recent.add({ path, name: baseName(path) })
      await refreshRecent()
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
    useUiStore
      .getState()
      .toast('No se pudo abrir ' + (entry.name || baseName(entry.path)), 'error')
    return
  }
  await applyProjectFile(res.path, res.content)
}

export async function clearRecent(): Promise<void> {
  await api.recent.clear().catch(() => {})
  await refreshRecent()
}

export function newProject(): void {
  const store = useProjectStore.getState()
  if (store.dirty && !window.confirm('Hay cambios sin guardar. Crear un proyecto nuevo?')) {
    return
  }
  audioEngine.unload()
  store.reset()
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

export function importPlainText(text: string): boolean {
  const lines = linesFromPlainText(text)
  return applyImportedLines(lines, 'texto')
}

export async function importLyricsDialog(): Promise<boolean> {
  const res = await api.dialog.openLyrics()
  if (!res) return false
  const ext = (res.name.split('.').pop() || '').toLowerCase()
  const fmt = ext === 'txt' ? 'txt' : ext
  if (fmt === 'txt') {
    return applyImportedLines(linesFromPlainText(res.content), 'txt')
  }
  try {
    const lines = parseImported(fmt, res.content, useProjectStore.getState().project.opts.defaultDuration)
    return applyImportedLines(lines, '.' + fmt)
  } catch {
    useUiStore.getState().toast('Archivo invalido: .' + fmt, 'error')
    return false
  }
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
  if (res.canceled) return false
  useUiStore.getState().toast('Exportado ' + format.toUpperCase(), 'success')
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
