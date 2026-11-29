export function mediaUrl(path: string): string {
  return 'lsmedia://file/?p=' + encodeURIComponent(path)
}

export function baseName(path: string): string {
  const parts = path.split(/[\\/]/)
  const file = parts[parts.length - 1] || path
  return file.replace(/\.[^.]+$/, '')
}

export function fileName(path: string): string {
  const parts = path.split(/[\\/]/)
  return parts[parts.length - 1] || path
}

export function dirName(path: string): string {
  const index = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'))
  return index > 0 ? path.slice(0, index) : ''
}

export function joinPath(dir: string, name: string): string {
  if (!dir) return name
  const sep = dir.includes('\\') ? '\\' : '/'
  return dir.endsWith('/') || dir.endsWith('\\') ? dir + name : dir + sep + name
}

export function safeFileName(name: string): string {
  return (name || 'lyricsync').replace(/[\\/:*?"<>|]+/g, '_').trim() || 'lyricsync'
}

export function isAudioPath(path: string): boolean {
  return /\.(mp3|wav|flac|ogg|oga|opus|m4a|aac|aiff|aif|webm)$/i.test(path)
}
