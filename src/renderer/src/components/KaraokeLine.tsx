import type { CSSProperties, ReactElement } from 'react'
import type { Line, PresenterLine, Word } from '../../../shared/types'
import { effectiveWordEnd, letterProgress } from '../../../core/karaoke'

interface Props {
  line: PresenterLine
  ms: number
  offset?: number
  defaultDuration?: number
  variant?: 'accent' | 'warm' | 'plain'
  className?: string
}

function wordProgress(
  word: PresenterLine['words'][number],
  next: PresenterLine['words'][number] | undefined,
  line: PresenterLine,
  ms: number,
  offset: number,
  defaultDuration: number
): number {
  if (word.startMs === null) return 0
  const start = word.startMs + offset
  const endAbs =
    effectiveWordEnd(word as Word, next as Word | undefined, line as unknown as Line, defaultDuration) ??
    start + defaultDuration
  const end = endAbs + offset
  if (ms <= start) return 0
  if (ms >= end) return 100
  const lp = letterProgress(word as Word, ms, offset, end)
  if (lp !== null) return lp
  return Math.max(0, Math.min(100, ((ms - start) / Math.max(1, end - start)) * 100))
}

export function KaraokeLine({
  line,
  ms,
  offset = 0,
  defaultDuration = 2000,
  variant = 'plain',
  className = ''
}: Props): ReactElement {
  const hasWordTimes = line.words.some(w => w.startMs !== null)

  if (!hasWordTimes) {
    const start = line.startMs !== null ? line.startMs + offset : null
    const end =
      line.endMs !== null
        ? line.endMs + offset
        : start !== null
          ? start + defaultDuration
          : null
    let p = 0
    if (start !== null && end !== null) {
      if (ms >= end) p = 100
      else if (ms > start) p = ((ms - start) / Math.max(1, end - start)) * 100
    }
    return (
      <div className={`kara-line ${variant} ${className}`}>
        <span className="kara-word" style={{ '--p': `${p}%` } as CSSProperties}>
          <span className="kara-base">{line.text}</span>
          <span className="kara-fill" aria-hidden>
            {line.text}
          </span>
        </span>
      </div>
    )
  }

  return (
    <div className={`kara-line ${variant} ${className}`}>
      {line.words.map((word, i) => {
        const p = wordProgress(
          word,
          line.words[i + 1],
          line,
          ms,
          offset,
          defaultDuration
        )
        return (
          <span
            key={i}
            className="kara-word"
            style={{ '--p': `${p}%` } as CSSProperties}
          >
            <span className="kara-base">{word.word}</span>
            <span className="kara-fill" aria-hidden>
              {word.word}
            </span>
          </span>
        )
      })}
    </div>
  )
}
