export function mediaUrl(path: string): string {
  return 'lsmedia://file/?p=' + encodeURIComponent(path)
}

export function baseName(path: string): string {
  const parts = path.split(/[\\/]/)
  const file = parts[parts.length - 1] || path
  return file.replace(/\.[^.]+$/, '')
}

export function safeFileName(name: string): string {
  return (name || 'lyricsync').replace(/[\\/:*?"<>|]+/g, '_').trim() || 'lyricsync'
}

export function isAudioPath(path: string): boolean {
  return /\.(mp3|wav|flac|ogg|oga|opus|m4a|aac|aiff|aif|webm)$/i.test(path)
}
