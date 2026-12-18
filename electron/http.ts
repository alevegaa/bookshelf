export const userAgent = 'BookShelf/1.4.1 (+https://github.com/alevegaa/bookshelf)'

export async function readBytes(response: Response, max: number, unavailable: string) {
  if (!response.body || Number(response.headers.get('content-length')) > max) {
    await response.body?.cancel()
    throw new Error(unavailable)
  }
  const reader = response.body.getReader()
  const buffers: Uint8Array[] = []
  let size = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > max) throw new Error(unavailable)
      buffers.push(value)
    }
    return Buffer.concat(buffers)
  } finally { await reader.cancel().catch(() => {}) }
}
