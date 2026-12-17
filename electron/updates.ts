import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { lstat, mkdir, open, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { UpdateStatus } from './types'

const releases = 'https://api.github.com/repos/alevegaa/bookshelf/releases'
const downloadHosts = new Set(['release-assets.githubusercontent.com', 'objects.githubusercontent.com'])
const maxBytes = 512 * 1024 * 1024
const stable = /^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/
const invalidRelease = 'No se pudo verificar el instalador de esta versión. Inténtalo más tarde.'
class UpdateError extends Error {}

interface Candidate { version: string; id: number; size: number; digest: string }
interface Dependencies {
  directory: string
  installed: string
  request: typeof fetch
  notify: (state: UpdateStatus) => void
}

export function selectUpdate(data: unknown, installed: string): Candidate | undefined {
  const release = data as { tag_name?: string; draft?: boolean; prerelease?: boolean; assets?: unknown[] }
  if (!release || typeof release.tag_name !== 'string' || !release.tag_name.startsWith('v') ||
      release.draft !== false || release.prerelease !== false) throw new UpdateError(invalidRelease)
  const version = release.tag_name.slice(1)
  if (!stable.test(version) || !stable.test(installed)) throw new UpdateError(invalidRelease)
  const current = installed.split('.').map(Number)
  const difference = version.split('.').map((part, i) => Number(part) - current[i]).find(n => n !== 0)
  if (!difference || difference < 0) return

  if (!Array.isArray(release.assets)) throw new UpdateError(invalidRelease)
  const matches = release.assets.filter(asset =>
    (asset as { name?: string })?.name === 'BookShelf.Setup.' + version + '.exe')
  const asset = matches[0] as { id: number; state: string; size: number; digest: string }
  if (matches.length !== 1 || asset.state !== 'uploaded' || !Number.isSafeInteger(asset.id) || asset.id < 1 ||
      !Number.isSafeInteger(asset.size) || asset.size < 2 || asset.size > maxBytes ||
      typeof asset.digest !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(asset.digest)) throw new UpdateError(invalidRelease)
  return { version, id: asset.id, size: asset.size, digest: asset.digest.slice(7) }
}

async function verified(file: string, asset: Candidate) {
  try {
    const stat = await lstat(file)
    if (!stat.isFile() || stat.size !== asset.size) return false
    const hash = createHash('sha256')
    let first = true
    for await (const chunk of createReadStream(file)) {
      if (first && (chunk[0] !== 0x4d || chunk[1] !== 0x5a)) return false
      first = false
      hash.update(chunk)
    }
    return hash.digest('hex') === asset.digest
  } catch { return false }
}

function ensureSuccess(response: Response) {
  if (response.status === 404) throw new UpdateError('La versión solicitada no está disponible. Vuelve a buscar actualizaciones más tarde.')
  if (response.status === 403 || response.status === 429) throw new UpdateError('GitHub ha limitado las solicitudes. Inténtalo más tarde.')
  if (response.status !== 200 || !response.body) throw new UpdateError('GitHub no está disponible. Inténtalo más tarde.')
}

// The renderer never supplies an address, file name, digest or process arguments.
export class WindowsUpdates {
  private state: UpdateStatus = { phase: 'idle', automatic: true }
  private candidate?: Candidate
  private readonly installer: string
  private readonly manual: string
  private busy = false
  constructor(private readonly deps: Dependencies) {
    this.installer = join(deps.directory, 'BookShelf-update.exe')
    this.manual = join(deps.directory, 'manual')
  }

  get status() { return this.state }

  private send(patch: Partial<UpdateStatus>) {
    this.state = { ...this.state, ...patch }
    this.deps.notify(this.state)
  }

  async init() {
    try {
      await mkdir(this.deps.directory, { recursive: true, mode: 0o700 })
      // Remove only the updater's 1.1.0 credential. Never read or decrypt it.
      // A locked file can be retried next launch without blocking public updates.
      await rm(join(this.deps.directory, 'github.bin'), { force: true }).catch(() => {})
      const automatic = await lstat(this.manual).then(() => false, error => {
        if (error.code === 'ENOENT') return true
        throw error
      })
      this.send({ automatic })
      await rm(this.installer + '.part', { force: true })
    } catch {
      this.send({ phase: 'error', automatic: false, message: 'No se pudo preparar la carpeta de actualizaciones.' })
    }
  }

  async setAutomatic(enabled: boolean) {
    if (typeof enabled !== 'boolean' || this.busy) return
    this.busy = true
    try {
      if (enabled) await rm(this.manual, { force: true })
      else await writeFile(this.manual, '', { flag: 'wx' })
      this.send({ automatic: enabled })
    } catch {
      this.send({ message: 'No se pudo guardar la preferencia.' })
      return
    } finally { this.busy = false }
    if (enabled && this.state.phase !== 'ready') await this.check()
  }

  async check() {
    if (this.busy) return
    this.busy = true
    this.candidate = undefined
    this.send({ phase: 'checking', version: undefined, percent: undefined, message: undefined })
    try {
      const response = await this.deps.request(releases + '/latest', {
        headers: { 'User-Agent': 'BookShelf-Windows', Accept: 'application/vnd.github+json' },
        credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(20000)
      })
      ensureSuccess(response)
      const asset = selectUpdate(await response.json(), this.deps.installed)
      this.send({ checkedAt: Date.now() })
      if (!asset) {
        await rm(this.installer, { force: true }).catch(() => {})
        this.send({ phase: 'current' })
        return
      }
      if (!await verified(this.installer, asset)) await this.download(asset)
      this.candidate = asset
      this.send({ phase: 'ready', version: asset.version, percent: 100 })
    } catch (error) {
      this.send({
        phase: 'error',
        message: error instanceof UpdateError ? error.message : 'No se pudo completar la actualización. Comprueba la conexión y el espacio disponible.'
      })
    } finally { this.busy = false }
  }

  private async download(asset: Candidate) {
    this.send({ phase: 'downloading', version: asset.version, percent: 0 })
    const signal = AbortSignal.timeout(20 * 60 * 1000)
    let response = await this.deps.request(releases + '/assets/' + asset.id, {
      headers: { 'User-Agent': 'BookShelf-Windows', Accept: 'application/octet-stream' },
      credentials: 'omit', signal, redirect: 'manual'
    })
    if (response.status === 302) {
      const url = new URL(response.headers.get('location') ?? '')
      if (url.protocol !== 'https:' || !downloadHosts.has(url.hostname) || url.port || url.username || url.password) {
        throw new UpdateError(invalidRelease)
      }
      response = await this.deps.request(url, { credentials: 'omit', signal, redirect: 'error' })
    }
    ensureSuccess(response)
    const temp = this.installer + '.part'
    const reader = response.body!.getReader()
    let received = 0
    try {
      const handle = await open(temp, 'wx', 0o600)
      try {
        for (;;) {
          const chunk = await reader.read()
          if (chunk.done) break
          received += chunk.value.length
          if (received > asset.size) throw new UpdateError(invalidRelease)
          await handle.writeFile(chunk.value)
          const percent = Math.floor(received * 100 / asset.size)
          if (percent !== this.state.percent) this.send({ percent })
        }
      } finally { await handle.close() }
      if (received !== asset.size || !await verified(temp, asset)) throw new UpdateError(invalidRelease)
      await rename(temp, this.installer)
    } finally {
      await reader.cancel().catch(() => {})
      await rm(temp, { force: true }).catch(() => {})
    }
  }

  async install(confirm: (version: string) => Promise<boolean>, launch: (file: string) => Promise<void>) {
    const asset = this.candidate
    if (!asset || this.state.phase !== 'ready' || this.busy) return
    this.busy = true
    try {
      if (!await confirm(asset.version)) return
      this.send({ phase: 'installing' })
      if (!await verified(this.installer, asset)) {
        await rm(this.installer, { force: true })
        throw new UpdateError(invalidRelease)
      }
      await launch(this.installer)
    } catch (error) {
      this.send({ phase: 'error', message: error instanceof UpdateError ? error.message : 'No se pudo abrir el instalador. Inténtalo de nuevo.' })
    } finally { this.busy = false }
  }
}
