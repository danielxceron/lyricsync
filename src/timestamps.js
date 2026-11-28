export function pad(n, len) {
  return String(n).padStart(len, '0')
}

export function msToSrtTs(ms) {
  ms = Math.floor(Math.max(0, ms))
  const h = Math.floor(ms / 3600000)
  const m = Math.floor((ms % 3600000) / 60000)
  const s = Math.floor((ms % 60000) / 1000)
  const mss = ms % 1000
  return pad(h, 2) + ':' + pad(m, 2) + ':' + pad(s, 2) + ',' + pad(mss, 3)
}

export function msToVttTs(ms) {
  return msToSrtTs(ms).replace(',', '.')
}

export function msToLrcTs(ms) {
  ms = Math.floor(Math.max(0, ms))
  const m = Math.floor(ms / 60000)
  const s = Math.floor((ms % 60000) / 1000)
  const cs = Math.floor((ms % 1000) / 10)
  return pad(m, 2) + ':' + pad(s, 2) + '.' + pad(cs, 2)
}

export function msToAssTs(ms) {
  ms = Math.floor(Math.max(0, ms))
  const h = Math.floor(ms / 3600000)
  const m = Math.floor((ms % 3600000) / 60000)
  const s = Math.floor((ms % 60000) / 1000)
  const cs = Math.floor((ms % 1000) / 10)
  return h + ':' + pad(m, 2) + ':' + pad(s, 2) + '.' + pad(cs, 2)
}

export function msToDisplay(ms) {
  ms = Math.floor(Math.max(0, ms))
  const h = Math.floor(ms / 3600000)
  const m = Math.floor((ms % 3600000) / 60000)
  const s = Math.floor((ms % 60000) / 1000)
  const mss = ms % 1000
  return pad(h, 2) + ':' + pad(m, 2) + ':' + pad(s, 2) + '.' + pad(mss, 3)
}

function mmss(partM, partS) {
  const m = parseInt(partM) || 0
  const sp = String(partS).split('.')
  const s = parseInt(sp[0]) || 0
  const frac = sp[1] || '0'
  const fracMs =
    frac.length <= 2 ? (parseInt(frac) || 0) * 10 : parseInt(frac.slice(0, 3)) || 0
  return m * 60000 + s * 1000 + fracMs
}

export function tsToMs(ts) {
  ts = String(ts).trim()
  if (!ts) return 0
  const parts = ts.replace(',', '.').split(':')
  if (parts.length === 3) {
    return (parseInt(parts[0]) || 0) * 3600000 + mmss(parts[1], parts[2])
  }
  if (parts.length === 2) return mmss(parts[0], parts[1])
  return 0
}