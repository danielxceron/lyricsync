import { protocol } from 'electron'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { extname } from 'node:path'
import { Readable } from 'node:stream'

export const MEDIA_SCHEME = 'lsmedia'

const AUDIO_MIME: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
  '.ogg': 'audio/ogg',
  '.oga': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.webm': 'audio/webm',
  '.aiff': 'audio/aiff',
  '.aif': 'audio/aiff'
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'Range, Content-Type',
  'Access-Control-Expose-Headers': 'Content-Range, Content-Length, Accept-Ranges'
}

export function registerMediaScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: MEDIA_SCHEME,
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        corsEnabled: true,
        stream: true,
        bypassCSP: false
      }
    }
  ])
}

function parseRange(
  range: string | null,
  size: number
): { start: number; end: number } | null {
  if (!range) return null
  const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim())
  if (!m) return null
  let start: number
  let end: number
  if (!m[1] && m[2]) {
    const suffix = parseInt(m[2], 10)
    if (!Number.isFinite(suffix) || suffix <= 0) return null
    start = Math.max(0, size - suffix)
    end = size - 1
  } else {
    start = m[1] ? parseInt(m[1], 10) : 0
    end = m[2] ? parseInt(m[2], 10) : size - 1
  }
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null
  if (start >= size || start > end) return null
  return { start, end: Math.min(end, size - 1) }
}

export function handleMediaProtocol(): void {
  protocol.handle(MEDIA_SCHEME, async request => {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS })
    }

    let filePath: string
    try {
      const url = new URL(request.url)
      filePath = decodeURIComponent(url.searchParams.get('p') || '')
    } catch {
      return new Response('Bad request', { status: 400, headers: CORS })
    }

    if (!filePath) {
      return new Response('Missing path', { status: 400, headers: CORS })
    }

    const ext = extname(filePath).toLowerCase()
    const mime = AUDIO_MIME[ext]
    if (!mime) {
      return new Response('Unsupported media type', { status: 415, headers: CORS })
    }

    let info
    try {
      info = await stat(filePath)
    } catch {
      return new Response('Not found', { status: 404, headers: CORS })
    }
    if (!info.isFile()) {
      return new Response('Not a file', { status: 404, headers: CORS })
    }

    const size = info.size
    const range = parseRange(request.headers.get('range'), size)
    const baseHeaders: Record<string, string> = {
      ...CORS,
      'Content-Type': mime,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-store'
    }

    if (request.headers.get('range') && !range) {
      return new Response(null, {
        status: 416,
        headers: { ...baseHeaders, 'Content-Range': `bytes */${size}` }
      })
    }

    if (range) {
      const stream = createReadStream(filePath, { start: range.start, end: range.end })
      return new Response(Readable.toWeb(stream) as unknown as ReadableStream, {
        status: 206,
        headers: {
          ...baseHeaders,
          'Content-Length': String(range.end - range.start + 1),
          'Content-Range': `bytes ${range.start}-${range.end}/${size}`
        }
      })
    }

    if (request.method === 'HEAD') {
      return new Response(null, {
        status: 200,
        headers: { ...baseHeaders, 'Content-Length': String(size) }
      })
    }

    const stream = createReadStream(filePath)
    return new Response(Readable.toWeb(stream) as unknown as ReadableStream, {
      status: 200,
      headers: { ...baseHeaders, 'Content-Length': String(size) }
    })
  })
}
