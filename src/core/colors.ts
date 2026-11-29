import type { ColorMode, Line } from '../shared/types'

export interface TagColor {
  id: string
  name: string
  value: string
}

/** Estado de etiqueta de un texto: color manual, automático o excluido. */
export interface TextTag {
  color: string | null
  colorMode: ColorMode
}

/**
 * Paleta fija de etiquetas. Los valores funcionan en tema claro y oscuro; el
 * color del texto se calcula con `readableTextColor`.
 */
export const TAG_COLORS: readonly TagColor[] = [
  { id: 'red', name: 'Rojo', value: '#e5484d' },
  { id: 'crimson', name: 'Carmesí', value: '#e93d82' },
  { id: 'orange', name: 'Naranja', value: '#f76b15' },
  { id: 'amber', name: 'Ámbar', value: '#f5a524' },
  { id: 'yellow', name: 'Amarillo', value: '#f5d90a' },
  { id: 'lime', name: 'Lima', value: '#a8d916' },
  { id: 'green', name: 'Verde', value: '#30a46c' },
  { id: 'emerald', name: 'Esmeralda', value: '#10b981' },
  { id: 'teal', name: 'Turquesa', value: '#12a594' },
  { id: 'cyan', name: 'Cian', value: '#06b6d4' },
  { id: 'sky', name: 'Cielo', value: '#38bdf8' },
  { id: 'blue', name: 'Azul', value: '#0d99ff' },
  { id: 'indigo', name: 'Índigo', value: '#5b5bd6' },
  { id: 'violet', name: 'Violeta', value: '#8e4ec6' },
  { id: 'purple', name: 'Púrpura', value: '#a855f7' },
  { id: 'fuchsia', name: 'Fucsia', value: '#d6409f' },
  { id: 'pink', name: 'Rosa', value: '#f06292' },
  { id: 'slate', name: 'Pizarra', value: '#64748b' }
]

const HEX_RE = /^#[0-9a-f]{6}$/i

export function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && HEX_RE.test(value)
}

export function normalizeTagColor(value: unknown): string | null {
  return isHexColor(value) ? value.toLowerCase() : null
}

export function tagColorName(value: string | null | undefined): string | null {
  if (!value) return null
  const lower = value.toLowerCase()
  return TAG_COLORS.find(c => c.value.toLowerCase() === lower)?.name ?? null
}

/** Blanco o casi negro según la luminancia percibida del color. */
export function readableTextColor(value: string): string {
  if (!isHexColor(value)) return '#ffffff'
  const n = parseInt(value.slice(1), 16)
  const r = (n >> 16) & 255
  const g = (n >> 8) & 255
  const b = n & 255
  const yiq = (r * 299 + g * 587 + b * 114) / 1000
  return yiq >= 150 ? '#101014' : '#ffffff'
}

/**
 * Las etiquetas se agrupan por el texto exacto de la línea: mayúsculas,
 * acentos y espacios deben coincidir. Las líneas vacías no se etiquetan.
 */
export function canTagText(text: string): boolean {
  return text.trim().length > 0
}

/** FNV-1a de 32 bits: hash estable entre sesiones y proyectos. */
export function hashText(text: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

/** Color automático determinista para un texto. */
export function autoColorForText(text: string): string {
  return TAG_COLORS[hashText(text) % TAG_COLORS.length].value
}

/** Textos no vacíos que aparecen dos o más veces (coincidencia exacta). */
export function collectRepeatedTexts(
  lines: readonly Pick<Line, 'text'>[]
): Set<string> {
  const counts = new Map<string, number>()
  for (const line of lines) {
    if (!canTagText(line.text)) continue
    counts.set(line.text, (counts.get(line.text) ?? 0) + 1)
  }
  const repeated = new Set<string>()
  for (const [text, count] of counts) {
    if (count >= 2) repeated.add(text)
  }
  return repeated
}

/**
 * Color efectivo de una línea: manual > exclusión explícita > automático.
 * Los textos únicos no reciben color automático.
 */
export function resolveLineTag(
  line: Pick<Line, 'text' | 'color' | 'colorMode'>,
  repeated: ReadonlySet<string>,
  autoEnabled: boolean
): string | null {
  const manual = normalizeTagColor(line.color)
  if (manual) return manual
  if (!autoEnabled || !canTagText(line.text)) return null
  if ((line.colorMode ?? 'auto') === 'off') return null
  return repeated.has(line.text) ? autoColorForText(line.text) : null
}

/** Colores efectivos de todas las líneas, indexados por id. */
export function resolveLineTags(
  lines: readonly Line[],
  autoEnabled: boolean
): Map<string, string> {
  const repeated = collectRepeatedTexts(lines)
  const colors = new Map<string, string>()
  for (const line of lines) {
    const color = resolveLineTag(line, repeated, autoEnabled)
    if (color) colors.set(line.id, color)
  }
  return colors
}

/** Color de la primera línea etiquetada con el mismo texto exacto. */
export function findTextColor(
  lines: readonly Pick<Line, 'id' | 'text' | 'color'>[],
  text: string,
  excludeId?: string
): string | null {
  if (!canTagText(text)) return null
  for (const line of lines) {
    if (line.id === excludeId) continue
    if (line.text === text) {
      const color = normalizeTagColor(line.color)
      if (color) return color
    }
  }
  return null
}

/**
 * Estado del grupo de líneas con el mismo texto. Un color manual gana sobre
 * una exclusión; si no hay ninguno, se conserva la exclusión del grupo.
 */
export function findTextTag(
  lines: readonly Pick<Line, 'id' | 'text' | 'color' | 'colorMode'>[],
  text: string,
  excludeId?: string
): TextTag | null {
  if (!canTagText(text)) return null
  let found = false
  let off = false
  for (const line of lines) {
    if (line.id === excludeId || line.text !== text) continue
    found = true
    const color = normalizeTagColor(line.color)
    if (color) return { color, colorMode: 'auto' }
    if (line.colorMode === 'off') off = true
  }
  return found ? { color: null, colorMode: off ? 'off' : 'auto' } : null
}

/** Aplica un estado a todas las líneas con el mismo texto exacto. */
export function applyTextTag(
  lines: Line[],
  text: string,
  tag: TextTag
): void {
  if (!canTagText(text)) return
  const color = normalizeTagColor(tag.color)
  const mode: ColorMode = color ? 'auto' : tag.colorMode
  for (const line of lines) {
    if (line.text !== text) continue
    line.color = color
    if (mode === 'off') line.colorMode = 'off'
    else delete line.colorMode
  }
}

/** Atajo de compatibilidad: aplica un color manual (o automático si es null). */
export function applyTextColor(
  lines: Line[],
  text: string,
  color: string | null
): void {
  applyTextTag(lines, text, { color, colorMode: 'auto' })
}

/**
 * Deja una sola etiqueta por texto exacto. Si dos líneas del mismo texto
 * tienen colores distintos, gana la primera etiquetada en el orden actual.
 * Una exclusión explícita se conserva si el grupo no tiene color manual.
 */
export function normalizeLineTags(lines: Line[]): void {
  const byText = new Map<string, TextTag>()
  for (const line of lines) {
    if (!canTagText(line.text)) continue
    const color = normalizeTagColor(line.color)
    if (color) {
      const prev = byText.get(line.text)
      if (!prev || !prev.color) byText.set(line.text, { color, colorMode: 'auto' })
      continue
    }
    const prev = byText.get(line.text)
    if (line.colorMode === 'off') {
      if (!prev) byText.set(line.text, { color: null, colorMode: 'off' })
      else if (!prev.color && prev.colorMode !== 'off') {
        byText.set(line.text, { color: null, colorMode: 'off' })
      }
    } else if (!prev) {
      byText.set(line.text, { color: null, colorMode: 'auto' })
    }
  }
  for (const line of lines) {
    if (!canTagText(line.text)) {
      line.color = null
      delete line.colorMode
      continue
    }
    const tag = byText.get(line.text) ?? { color: null, colorMode: 'auto' }
    line.color = tag.color
    if (tag.colorMode === 'off' && !tag.color) line.colorMode = 'off'
    else delete line.colorMode
  }
}

/** Alias histórico. */
export function normalizeLineColors(lines: Line[]): void {
  normalizeLineTags(lines)
}
