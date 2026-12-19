// Render the original BookShelf artwork directly at Retina resolution.
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const { crc32, deflateSync } = require('node:zlib')
const { tmpdir } = require('node:os')

function chunk(type, data) {
  const block = Buffer.alloc(data.length + 12)
  block.writeUInt32BE(data.length)
  block.write(type, 4)
  data.copy(block, 8)
  block.writeUInt32BE(crc32(block.subarray(4, -4)), block.length - 4)
  return block
}

function png(n, bitmap) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(n)
  header.writeUInt32BE(n, 4)
  header.set([8, 6], 8)
  // Windows DIB is bottom-up BGRA. PNG uses unpremultiplied RGBA and
  // a filter byte at the start of each row.
  const rows = Buffer.alloc((1 + 4 * n) * n)
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = 40 + ((n - 1 - y) * n + x) * 4
      const o = 1 + y * (1 + n * 4) + x * 4
      const alpha = bitmap[i + 3]
      if (!alpha) continue
      for (let k = 0; k < 3; k++) {
        rows[o + k] = Math.min(255, Math.round(bitmap[i + 2 - k] * 255 / alpha))
      }
      rows[o + 3] = alpha
    }
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))])
}

module.exports = function macIcon(render, destination) {
  const temp = fs.mkdtempSync(path.join(tmpdir(), 'bookshelf-icon-'))
  try {
    const dir = path.join(temp, 'BookShelf.iconset')
    fs.mkdirSync(dir)
    const images = new Map()
    for (const size of [16, 32, 128, 256, 512]) {
      for (const scale of [1, 2]) {
        const n = size * scale
        if (!images.has(n)) images.set(n, png(n, render(n)))
        const name = 'icon_' + size + 'x' + size + (scale === 2 ? '@2x' : '') + '.png'
        fs.writeFileSync(path.join(dir, name), images.get(n))
      }
    }
    execFileSync('/usr/bin/iconutil', ['-c', 'icns', '-o', destination, dir])
  } finally {
    fs.rmSync(temp, { recursive: true, force: true })
  }
}
