import { Clipboard, Download } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { ReactElement } from 'react'
import type { ExportFormat } from '../../../../shared/types'
import { EXPORT_EXT, EXPORT_LABELS, generateFile } from '../../../../core/exporters'
import { useProjectStore } from '../../store/project'
import { useUiStore } from '../../store/ui'
import { exportLyrics } from '../../lib/project-actions'
import { toast } from '../../lib/commands'
import { ModalShell } from './ModalShell'
import { OptionRow, Section } from '../ui/controls'

const FORMATS: ExportFormat[] = [
  'srt',
  'lrc',
  'vtt',
  'srt-word',
  'srt-karaoke',
  'json',
  'ass'
]

export function ExportDialog(): ReactElement {
  const project = useProjectStore(s => s.project)
  const [format, setFormat] = useState<ExportFormat>('srt')
  const [onlySynced, setOnlySynced] = useState(false)
  const [includeWords, setIncludeWords] = useState(true)
  const [busy, setBusy] = useState(false)

  const content = useMemo(
    () =>
      generateFile(format, {
        lines: project.lines,
        onlySynced,
        includeWords,
        offset: project.opts.globalOffset,
        defaultDuration: project.opts.defaultDuration
      }),
    [project.lines, project.opts, format, onlySynced, includeWords]
  )

  const preview = content.length > 12000 ? content.slice(0, 12000) + '\n…' : content
  const hasLines = project.lines.length > 0

  const close = (): void => useUiStore.getState().closeDialog('export')

  const doExport = async (): Promise<void> => {
    if (!hasLines || busy) return
    setBusy(true)
    const ok = await exportLyrics(format, onlySynced, includeWords)
    setBusy(false)
    if (ok) close()
  }

  return (
    <ModalShell
      name="export"
      title="Exportar"
      subtitle="Elige un formato y ajusta las opciones de salida."
      icon={<Download size={16} color="var(--accent)" />}
      size="large"
      className="export-dialog"
      footer={
        <>
          <button className="btn" onClick={close}>
            Cerrar
          </button>
          <button
            className="btn primary"
            onClick={() => void doExport()}
            disabled={!hasLines || busy}
          >
            <Download size={12} />
            {busy ? 'Exportando…' : `Exportar .${EXPORT_EXT[format]}`}
          </button>
        </>
      }
    >
      <div className="export-layout">
        <div className="export-formats">
          <div className="insp-label">Formato</div>
          {FORMATS.map(f => (
            <button
              key={f}
              className={`export-card ${format === f ? 'selected' : ''}`}
              onClick={() => setFormat(f)}
            >
              <span className="t">{EXPORT_LABELS[f].title}</span>
              <span className="d">{EXPORT_LABELS[f].desc}</span>
            </button>
          ))}
        </div>

        <div className="export-detail">
          <Section title="Opciones">
            <OptionRow
              title="Solo líneas sincronizadas"
              description="Omite las líneas sin timestamp."
              on={onlySynced}
              onChange={setOnlySynced}
            />
            <OptionRow
              title="Incluir palabras"
              description="Exporta el timing de palabra cuando exista."
              on={includeWords}
              onChange={setIncludeWords}
            />
          </Section>

          <Section
            title="Vista previa"
            action={
              <button
                className="btn small"
                onClick={() => {
                  navigator.clipboard
                    .writeText(content)
                    .then(() => toast('Copiado al portapapeles', 'success'))
                    .catch(() => toast('No se pudo copiar', 'error'))
                }}
              >
                <Clipboard size={11} />
                Copiar
              </button>
            }
          >
            <pre className="srt-preview export-preview">
              {preview || '— sin contenido —'}
            </pre>
          </Section>

          <div className="hint">
            El JSON mantiene el contrato <b>lyricsync-json v1</b> del plugin.
          </div>
        </div>
      </div>
    </ModalShell>
  )
}
