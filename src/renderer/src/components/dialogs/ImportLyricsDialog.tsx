import { FileText, Upload } from 'lucide-react'
import { useState } from 'react'
import type { ReactElement } from 'react'
import { useUiStore } from '../../store/ui'
import { importLyricsDialog, importPlainText } from '../../lib/project-actions'
import { toast } from '../../lib/commands'
import { ModalShell } from './ModalShell'
import { Section } from '../ui/controls'

type Mode = 'paste' | 'file'

export function ImportLyricsDialog(): ReactElement {
  const [mode, setMode] = useState<Mode>('paste')
  const [text, setText] = useState('')

  const close = (): void => useUiStore.getState().closeDialog('importLyrics')

  const doImport = async (): Promise<void> => {
    if (mode === 'paste') {
      if (!text.trim()) {
        toast('Pega primero algo de texto', 'error')
        return
      }
      if (await importPlainText(text)) close()
      return
    }
    if (await importLyricsDialog()) close()
  }

  return (
    <ModalShell
      name="importLyrics"
      title="Importar letra"
      subtitle="Pega el texto o abre un archivo de letra existente."
      icon={<Upload size={16} color="var(--accent)" />}
      size="wide"
      className="import-dialog"
      footer={
        <>
          <button className="btn" onClick={close}>
            Cancelar
          </button>
          <button className="btn primary" onClick={() => void doImport()}>
            <Upload size={12} />
            {mode === 'paste' ? 'Importar' : 'Elegir archivo…'}
          </button>
        </>
      }
    >
      <div className="seg import-mode">
        <button
          className={mode === 'paste' ? 'active accent' : ''}
          onClick={() => setMode('paste')}
        >
          <FileText size={13} />
          Pegar texto
        </button>
        <button
          className={mode === 'file' ? 'active accent' : ''}
          onClick={() => setMode('file')}
        >
          <Upload size={13} />
          Abrir archivo
        </button>
      </div>

      {mode === 'paste' ? (
        <Section title="Letra" icon={<FileText size={11} />}>
          <textarea
            rows={12}
            value={text}
            onChange={e => setText(e.target.value)}
            placeholder={'Pega la letra aquí…\nCada línea será un bloque sincronizable.'}
            autoFocus
          />
          <div className="hint">
            Cada salto de línea crea una línea de la canción. Después podrás ajustar
            palabras y letras en el timeline.
          </div>
        </Section>
      ) : (
        <Section title="Archivo" icon={<Upload size={11} />}>
          <div className="hint" style={{ marginTop: 0, marginBottom: 10 }}>
            Formatos admitidos: <b>.srt</b>, <b>.lrc</b>, <b>.vtt</b>, <b>.json</b> y{' '}
            <b>.txt</b>.
          </div>
          <div className="hint" style={{ marginTop: 0 }}>
            Pulsa <b>Elegir archivo…</b> para abrir el explorador.
          </div>
        </Section>
      )}
    </ModalShell>
  )
}
