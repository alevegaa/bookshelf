import { execFile } from 'node:child_process'

const maxAudio = 6 * 1024 * 1024
const failed = 'No se pudo generar audio con las voces locales de Windows.'

// Never put book text, voice names or other renderer input on a command line.
export function speechInput(text: unknown, name: unknown, lang: unknown) {
  if (typeof text !== 'string' || !text.trim() || text.length > 200 ||
      typeof name !== 'string' || !name || name.length > 200 || /[\r\n\0]/.test(name) ||
      typeof lang !== 'string' || !/^[a-zA-Z0-9_-]{1,35}$/.test(lang)) throw new Error(failed)
  return name + '\n' + lang.replace(/_/g, '-') + '\n' + text
}

export function validVoiceAudio(bytes: Buffer) {
  return bytes.length > 44 && bytes.length <= maxAudio &&
    bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WAVE' &&
    bytes.readUInt32LE(4) + 8 === bytes.length
}

export class WindowsSpeech {
  private active?: ReturnType<typeof execFile>
  constructor(private readonly helper: string) {}
  cancel() { this.active?.kill(); this.active = undefined }

  async render(text: unknown, name: unknown, lang: unknown) {
    if (process.platform !== 'win32') throw new Error(failed)
    const input = speechInput(text, name, lang)
    this.cancel()
    return new Promise<ArrayBuffer>((resolve, reject) => {
      const job = execFile(this.helper, [], {
        encoding: 'buffer', timeout: 15000, maxBuffer: maxAudio, windowsHide: true
      }, (error, bytes) => {
        if (this.active === job) this.active = undefined
        if (error || !validVoiceAudio(bytes)) reject(new Error(failed))
        else resolve(Uint8Array.from(bytes).buffer)
      })
      this.active = job
      job.stdin?.on('error', () => reject(new Error(failed)))
      job.stdin?.end(input, 'utf8')
    })
  }
}
