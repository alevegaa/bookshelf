export function dictionaryWord(value: unknown) {
  if (typeof value !== 'string' || value.length > 128) return ''
  const word = value.normalize('NFC').trim().replace(/^[¿¡«“"'(]+|[»”"').,!?…:;]+$/gu, '').toLocaleLowerCase('es')
  return word.length <= 64 && /^\p{L}+(?:-\p{L}+)*$/u.test(word) ? word : ''
}

// Zero-based page starts, followed by one sentinel for the bottom of the strip.
export function stripOffsets(total: number, width: number, height: number, ratios: ReadonlyMap<number, number>) {
  const starts = [0]
  for (let i = 0; i < total; i++) {
    const ideal = Math.round(width * (ratios.get(i) ?? 1.5))
    // Bound the virtual document even for 3,000 unusually tall or narrow scans.
    starts.push(starts[i] + Math.max(Math.ceil(height / 6), Math.min(ideal, 10500)) + 6)
  }
  return starts
}

export function stripIndex(starts: number[], y: number) {
  let lo = 0, hi = starts.length - 1
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2)
    if (starts[mid] <= y) lo = mid
    else hi = mid
  }
  return lo
}

// Short utterances give local engines natural pauses and bounded input.
export function speechChunks(text: string) {
  const chunks: string[] = []
  let rest = text.replace(/\s+/gu, ' ').trim()
  while (rest.length > 200) {
    const prefix = rest.slice(0, 200)
    const sentences = [...prefix.matchAll(/[.?!…;:]\s/gu)]
    const last = sentences.at(-1)?.index
    let cut = last !== undefined ? last + 1 : prefix.lastIndexOf(' ')
    if (cut < 1) cut = /[\uD800-\uDBFF]$/.test(prefix) ? 199 : 200
    chunks.push(rest.slice(0, cut).trim())
    rest = rest.slice(cut).trimStart()
  }
  if (rest) chunks.push(rest)
  return chunks
}
