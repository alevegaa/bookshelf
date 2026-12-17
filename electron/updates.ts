import { createHash, randomUUID } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { lstat, mkdir, open, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { UpdateStatus } from './types'

const releases = 'https://api.github.com/repos/alevegaa/bookshelf/releases'
const downloadHosts = new Set(['release-assets.githubusercontent.com', 'objects.githubusercontent.com'])
const maxBytes = 512 * 1024 * 1024
const stable = /^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/
const invalidRelease = 'No se pudo verificar el instalador de esta versión. Inténtalo más tarde.'
class UpdateError extends Error {}
class AccessError extends UpdateError {}

interface Candidate { version: string; id: number; size: number; digest: string }
interface Dependencies {
  directory: string
  installed: string
  request: typeof fetch
  notify: (state: UpdateStatus) => void
  encrypt: (token: string) => Promise<Buffer>
  decrypt: (data: Buffer) => Promise<string>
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
  if ([401, 404].includes(response.status)) throw new AccessError('GitHub no ha dado acceso a la publicación. Comprueba los permisos del repositorio privado.')
  if (response.status === 403 || response.status === 429) throw new AccessError('GitHub ha limitado el acceso. Revisa los permisos o inténtalo más tarde.')
  if (response.status !== 200 || !response.body) throw new UpdateError('GitHub no está disponible. Inténtalo más tarde.')
}

// The renderer never supplies an address, file name, digest or process arguments.
export class WindowsUpdates {
  private state: UpdateStatus = { phase: 'idle', automatic: true, connected: false }
  private candidate?: Candidate
  private readonly installer: string
  private readonly access: string
  private readonly manual: string
  private busy = false
  constructor(private readonly deps: Dependencies) {
    this.installer = join(deps.directory, 'BookShelf-update.exe')
    this.access = join(deps.directory, 'github.bin')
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
      const exists = async (path: string) => lstat(path).then(() => true, error => {
        if (error.code === 'ENOENT') return false
        throw error
      })
      this.send({ automatic: !await exists(this.manual), connected: await exists(this.access) })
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

  private async credential() {
    if (!this.state.connected) return
    try { return await this.deps.decrypt(await readFile(this.access)) }
    catch { throw new AccessError('No se pudo recuperar el acceso guardado. Vuelve a conectar GitHub.') }
  }

  private async saveCredential(token: string) {
    const temp = this.access + '.' + randomUUID()
    try {
      await writeFile(temp, await this.deps.encrypt(token), { flag: 'wx', mode: 0o600 })
      await rename(temp, this.access)
      this.send({ connected: true })
    } catch { throw new AccessError('Windows no pudo proteger el acceso. No se ha guardado la clave.') }
    finally { await rm(temp, { force: true }).catch(() => {}) }
  }

  async setAccess(token: string | null) {
    if (this.busy) return
    if (token !== null) {
      if (typeof token !== 'string' || !/^github_pat_[a-zA-Z0-9_]{20,250}$/.test(token)) {
        this.send({ message: 'Usa un token de acceso específico de GitHub (fine-grained).' })
        return
      }
      return this.check(token)
    }
    this.busy = true
    try {
      await rm(this.access, { force: true })
      this.candidate = undefined
      this.send({ connected: false, phase: 'idle', checkedAt: undefined, version: undefined, message: undefined })
      await rm(this.installer, { force: true })
    } catch { this.send({ message: 'No se pudieron borrar todos los archivos de actualización.' }) }
    finally { this.busy = false }
  }

  async check(newToken?: string) {
    if (this.busy) return
    this.busy = true
    this.candidate = undefined
    this.send({ phase: 'checking', version: undefined, percent: undefined, message: undefined })
    try {
      const token = newToken ?? await this.credential()
      const headers: Record<string, string> = { 'User-Agent': 'BookShelf-Windows', Accept: 'application/vnd.github+json' }
      if (token) headers.Authorization = 'Bearer ' + token
      const response = await this.deps.request(releases + '/latest', {
        headers, redirect: 'error', signal: AbortSignal.timeout(20000)
      })
      ensureSuccess(response)
      const asset = selectUpdate(await response.json(), this.deps.installed)
      if (newToken) await this.saveCredential(newToken)
      this.send({ checkedAt: Date.now() })
      if (!asset) {
        await rm(this.installer, { force: true }).catch(() => {})
        this.send({ phase: 'current' })
        return
      }
      if (!await verified(this.installer, asset)) await this.download(asset, headers)
      this.candidate = asset
      this.send({ phase: 'ready', version: asset.version, percent: 100 })
    } catch (error) {
      this.send({
        phase: error instanceof AccessError ? 'access' : 'error',
        message: error instanceof UpdateError ? error.message : 'No se pudo completar la actualización. Comprueba la conexión y el espacio disponible.'
      })
    } finally { this.busy = false }
  }

  private async download(asset: Candidate, headers: Record<string, string>) {
    this.send({ phase: 'downloading', version: asset.version, percent: 0 })
    const signal = AbortSignal.timeout(20 * 60 * 1000)
    let response = await this.deps.request(releases + '/assets/' + asset.id, {
      signal, redirect: 'manual', headers: { ...headers, Accept: 'application/octet-stream' }
    })
    if (response.status === 302) {
      const url = new URL(response.headers.get('location') ?? '')
      if (url.protocol !== 'https:' || !downloadHosts.has(url.hostname) || url.port || url.username || url.password) {
        throw new UpdateError(invalidRelease)
      }
      // Never forward the GitHub authorization header to the asset CDN.
      response = await this.deps.request(url, { signal, redirect: 'error' })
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
