import {
  FileText,
  Music,
  Plus,
  Search,
  Upload,
  X
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, ReactElement } from 'react'
import type { Line } from '../../../shared/types'
import { findActiveLineIdx } from '../../../core/karaoke'
import { readableTextColor, resolveLineTags } from '../../../core/colors'
import { audioEngine } from '../../../core/audio-engine'
import { msToDisplay, msToShort } from '../../../core/timestamps'
import { useProjectStore } from '../store/project'
import { useTransportStore } from '../store/transport'
import { useUiStore } from '../store/ui'
import { captureMs } from '../lib/audio-actions'
import { toast } from '../lib/commands'

function lettersOf(line: Line, wordId: string): { ch: string; ms: number | null }[] {
  const word = line.words.find(w => w.id === wordId)
  if (!word) return []
  if (word.letters && word.letters.length === word.word.length) {
    return word.letters.map(l => ({ ch: l.ch, ms: l.ms }))
  }
  return word.word.split('').map(ch => ({ ch, ms: null }))
}

export function LyricsPanel(): ReactElement {
  const project = useProjectStore(s => s.project)
  const currentMs = useTransportStore(s => s.currentMs)
  const playing = useTransportStore(s => s.playing)
  const selection = useUiStore(s => s.selection)
  const selectedWord = useUiStore(s => s.selectedWord)
  const activeLineId = useUiStore(s => s.activeLineId)
  const mode = useUiStore(s => s.mode)
  const resyncMode = useUiStore(s => s.resyncMode)
  const autoScroll = project.opts.autoScroll
  const tagColors = useMemo(
    () => resolveLineTags(project.lines, project.opts.autoColorTags),
    [project.lines, project.opts.autoColorTags]
  )
  const [query, setQuery] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const listRef = useRef<HTMLDivElement>(null)
  const editRef = useRef<HTMLTextAreaElement>(null)

  const offset = project.opts.globalOffset
  const liveIdx = findActiveLineIdx(currentMs, project.lines, offset)
  const liveId = liveIdx >= 0 ? project.lines[liveIdx].id : null

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return project.lines
      .map((line, index) => ({ line, index }))
      .filter(({ line }) => !q || line.text.toLowerCase().includes(q))
  }, [project.lines, query])

  useEffect(() => {
    if (!autoScroll || !playing || !liveId) return
    const el = listRef.current?.querySelector<HTMLElement>(
      `[data-line="${liveId}"]`
    )
    el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [liveId, playing, autoScroll])

  useEffect(() => {
    if (editingId) {
      editRef.current?.focus()
      editRef.current?.select()
    }
  }, [editingId])

  const startEdit = (line: Line): void => {
    setEditingId(line.id)
    setDraft(line.text)
    useUiStore.getState().selectLine(line.id)
    useUiStore.getState().setActiveLine(line.id)
  }

  const commitEdit = (): void => {
    if (!editingId) return
    const text = draft.replace(/\s+/g, ' ').trim()
    const current = useProjectStore
      .getState()
      .project.lines.find(l => l.id === editingId)
    if (current && current.text !== text) {
      useProjectStore.getState().setLineText(editingId, text)
    }
    setEditingId(null)
  }

  const handleRowClick = (
    e: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean },
    line: Line
  ): void => {
    const ui = useUiStore.getState()
    if (e.shiftKey) ui.toggleLine(line.id)
    else ui.selectLine(line.id, e.ctrlKey || e.metaKey)
    ui.setActiveLine(line.id)
    if (!e.ctrlKey && !e.metaKey && !e.shiftKey && line.startMs !== null) {
      const target = Math.max(0, line.startMs + offset)
      audioEngine.seekToMs(target)
    }
  }

  const markWord = (line: Line, wordId: string): void => {
    const ui = useUiStore.getState()
    ui.selectWord(line.id, wordId)
    ui.setActiveLine(line.id)
    if (mode !== 'word') return
    const word = line.words.find(w => w.id === wordId)
    if (!word) return
    if (word.startMs !== null && !resyncMode) return
    const ms = Math.round(captureMs())
    const store = useProjectStore.getState()
    store.beginGesture()
    store.setWordTimes(line.id, word.id, ms, word.endMs)
    store.endGesture()
    toast('Palabra «' + word.word + '» en ' + msToDisplay(ms), 'success')
  }

  const markLetter = (
    line: Line,
    wordId: string,
    index: number,
    ch: string
  ): void => {
    const ui = useUiStore.getState()
    ui.selectWord(line.id, wordId, index)
    ui.setActiveLine(line.id)
    if (mode !== 'letter') return
    const word = line.words.find(w => w.id === wordId)
    const existing = word?.letters?.[index]
    if (existing && existing.ms !== null && !resyncMode) return
    const ms = Math.round(captureMs())
    const store = useProjectStore.getState()
    store.beginGesture()
    store.setLetterTime(line.id, wordId, index, ms)
    store.endGesture()
    toast('Letra «' + ch + '» en ' + msToDisplay(ms), 'success')
  }

  const addLine = (): void => {
    const store = useProjectStore.getState()
    const at = audioEngine.hasAudio() ? Math.round(audioEngine.getCurrentMs()) : null
    const id = store.addLine(at)
    useUiStore.getState().selectLine(id)
    useUiStore.getState().setActiveLine(id)
    setEditingId(id)
    setDraft('')
  }

  return (
    <section className="lyrics">
      <div className="panel-head">
        <FileText size={12} />
        Letra
        <span className="count">{project.lines.length} líneas</span>
        <div className="head-actions">
          <label className="lyrics-search">
            <Search size={11} />
            <input
              value={query}
              placeholder="Buscar…"
              onChange={e => setQuery(e.target.value)}
            />
            {query ? (
              <button
                className="icon-btn"
                style={{ width: 15, height: 15 }}
                onClick={() => setQuery('')}
              >
                <X size={10} />
              </button>
            ) : null}
          </label>
          <button className="btn small" onClick={addLine} title="Añadir línea">
            <Plus size={11} />
          </button>
          <button
            className="btn small"
            onClick={() => useUiStore.getState().openDialog('importLyrics')}
            title="Importar letra (SRT, LRC, VTT, JSON, TXT)"
          >
            <Upload size={11} />
            Importar
          </button>
        </div>
      </div>

      <div className="lyrics-list" ref={listRef}>
        {!project.lines.length ? (
          <div className="empty-state">
            <div className="big-icon">
              <Music size={20} />
            </div>
            <div>
              Importa la letra para comenzar.
              <br />
              Acepta <b>.srt</b>, <b>.lrc</b>, <b>.vtt</b>, <b>.json</b> o texto plano.
            </div>
            <button
              className="btn primary"
              onClick={() => useUiStore.getState().openDialog('importLyrics')}
            >
              <Upload size={12} />
              Importar letra
            </button>
          </div>
        ) : !rows.length ? (
          <div className="empty-state">Sin resultados para «{query}»</div>
        ) : (
          rows.map(({ line, index }) => {
            const isSelected = selection.includes(line.id)
            const isLive = liveId === line.id
            const wordCount = line.words.filter(w => w.startMs !== null).length
            const showWords =
              (mode === 'word' || mode === 'letter') &&
              (isSelected || isLive || activeLineId === line.id)
            const wordSel =
              selectedWord && selectedWord.lineId === line.id
                ? selectedWord
                : null
            const tag = tagColors.get(line.id) ?? null

            return (
              <div
                key={line.id}
                data-line={line.id}
                className={`lyric-row ${isSelected ? 'selected' : ''} ${
                  isLive ? 'active' : ''
                } ${line.startMs === null ? 'unsynced' : ''} ${
                  tag ? 'tagged' : ''
                }`}
                style={
                  tag
                    ? ({
                        '--tag': tag,
                        '--tag-fg': readableTextColor(tag)
                      } as CSSProperties)
                    : undefined
                }
                onClick={e => handleRowClick(e, line)}
                onDoubleClick={() => startEdit(line)}
                title={line.text || '(línea vacía)'}
              >
                <span className="idx">{String(index + 1).padStart(2, '0')}</span>
                <span
                  className="time"
                  title={
                    line.startMs !== null
                      ? msToDisplay(line.startMs) +
                        (line.endMs !== null ? ' → ' + msToDisplay(line.endMs) : '')
                      : 'Sin sincronizar'
                  }
                >
                  {line.startMs !== null ? msToShort(line.startMs) : '—'}
                </span>

                {editingId === line.id ? (
                  <textarea
                    ref={editRef}
                    className="lyric-edit"
                    rows={2}
                    value={draft}
                    onChange={e => setDraft(e.target.value)}
                    onClick={e => e.stopPropagation()}
                    onBlur={commitEdit}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault()
                        commitEdit()
                      }
                      if (e.key === 'Escape') {
                        e.preventDefault()
                        setEditingId(null)
                      }
                    }}
                  />
                ) : (
                  <span className="text">{line.text || <i className="mute">(vacía)</i>}</span>
                )}

                <span className="meta">
                  {wordCount > 0 ? (
                    <span className="badge words">{wordCount}p</span>
                  ) : null}
                  <span
                    className={`dot ${line.startMs !== null ? 'synced' : ''}`}
                    title={line.startMs !== null ? 'Sincronizada' : 'Sin sync'}
                  />
                </span>

                {showWords && line.words.length ? (
                  <div className="words-inline">
                    {line.words.map(word => {
                      const active = wordSel?.wordId === word.id
                      return (
                        <button
                          key={word.id}
                          className={`word-chip ${
                            word.startMs !== null ? 'synced' : ''
                          } ${active ? 'selected' : ''}`}
                          title={
                            word.startMs !== null
                              ? msToDisplay(word.startMs)
                              : 'Clic para marcar en el playhead'
                          }
                          onClick={e => {
                            e.stopPropagation()
                            markWord(line, word.id)
                          }}
                        >
                          {word.word}
                          {word.startMs !== null ? (
                            <span className="ms">{msToShort(word.startMs)}</span>
                          ) : null}
                        </button>
                      )
                    })}
                  </div>
                ) : null}

                {mode === 'letter' && wordSel && wordSel.lineId === line.id ? (
                  <div className="letter-strip">
                    {lettersOf(line, wordSel.wordId).map((l, i) => (
                      <button
                        key={i}
                        className={`letter-chip ${
                          l.ms !== null ? 'synced' : ''
                        } ${wordSel.letterIndex === i ? 'selected' : ''}`}
                        title={l.ms !== null ? msToDisplay(l.ms) : 'Marcar letra'}
                        onClick={e => {
                          e.stopPropagation()
                          markLetter(line, wordSel.wordId, i, l.ch)
                        }}
                      >
                        {l.ch === ' ' ? '␣' : l.ch}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            )
          })
        )}
      </div>
    </section>
  )
}
