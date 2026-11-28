let counter = 0

export function uid(prefix = 'id'): string {
  const c = globalThis.crypto
  if (c && typeof c.randomUUID === 'function') {
    return prefix + '_' + c.randomUUID().slice(0, 8)
  }
  counter += 1
  return prefix + '_' + Date.now().toString(36) + '_' + counter.toString(36)
}
