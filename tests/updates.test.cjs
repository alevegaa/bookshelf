const test = require('node:test')
const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const { mkdtemp, readdir, readFile, rm, writeFile } = require('node:fs/promises')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const { WindowsUpdates, selectUpdate } = require('../dist-electron/updates.js')

const bytes = Buffer.from('MZ-test-fixture')
const sha256 = value => createHash('sha256').update(value).digest('hex')
const api = 'https://api.github.com/repos/alevegaa/bookshelf/releases'
const release = {
  draft: false, prerelease: false, tag_name: 'v1.10.0',
  assets: [{ id: 17, name: 'BookShelf.Setup.1.10.0.exe', state: 'uploaded', size: bytes.length, digest: 'sha256:' + sha256(bytes) }]
}

async function setup(t, respond, overrides = {}) {
  const directory = await mkdtemp(join(tmpdir(), 'bookshelf-update-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const states = [], calls = []
  const deps = {
    installed: '1.9.9', directory, notify: state => states.push(state),
    request: async (url, options) => {
      calls.push({ url: String(url), options })
      if (String(url) === api + '/latest') return Response.json(release)
      return respond ? respond(String(url), options) : new Response(bytes)
    },
    encrypt: async token => Buffer.from(token).reverse(),
    decrypt: async data => data.reverse().toString(),
    ...overrides
  }
  const updates = new WindowsUpdates(deps)
  await updates.init()
  return { updates, deps, states, calls, directory, file: join(directory, 'BookShelf-update.exe') }
}

test('selects only newer stable Windows releases and compares versions numerically', () => {
  assert.equal(selectUpdate(release,'1.9.9').version, '1.10.0')
  for (const installed of ['1.10.0', '1.10.1', '2.0.0']) assert.equal(selectUpdate(release,installed), undefined)
  for (const patch of [{ draft:true }, { prerelease:true }, { tag_name:'v2.0.0-beta.1' },
    { tag_name:'v1.2.3/../oops' }, { assets:[] }, { assets:[...release.assets,...release.assets] }]) {
    assert.throws(() => selectUpdate({ ...release, ...patch }, '1.0.0'))
  }
  for (const patch of [{ id: -1 }, { id: '17' }, { size: 2**30 }, { digest: undefined },
    { digest: 'md5:bad' }, { name:'other.exe' }, { state:'starter' }]) {
    assert.throws(() => selectUpdate({ ...release, assets:[{...release.assets[0], ...patch}] }, '1.0.0'))
  }
})

test('coalesces concurrent checks, caches verified bytes and requires confirmation to install', async t => {
  const { updates, calls, states, file, deps } = await setup(t)
  await Promise.all([updates.check(), updates.check()])
  assert.deepEqual(calls.map(c => c.url), [api+'/latest',api+'/assets/17'])
  assert.deepEqual(await readFile(file), bytes)
  assert.ok(states.some(s => s.phase === 'downloading' && s.percent === 100))
  assert.equal(updates.status.phase, 'ready')
  const restarted = new WindowsUpdates(deps)
  await restarted.init()
  await restarted.check()
  assert.equal(calls.length, 3)
  const launches = []
  await restarted.install(async () => false, async path => launches.push(path))
  assert.equal(restarted.status.phase, 'ready')
  assert.deepEqual(launches, [])
  await restarted.install(async v => v === '1.10.0', async path => launches.push(path))
  assert.deepEqual(launches, [file])
})

test('rejects a changed executable even after a successful download', async t => {
  const { updates, file, directory } = await setup(t)
  await updates.check()
  await writeFile(file, Buffer.from('MZ-bad!-fixture'))
  let launched = false
  await updates.install(async () => true, async () => { launched = true })
  assert.equal(launched, false)
  assert.equal(updates.status.phase, 'error')
  assert.deepEqual(await readdir(directory), [])
})

test('incomplete, oversized or corrupted downloads never leave an installer or partial file', async t => {
  for (const invalid of [bytes.subarray(0,4), Buffer.concat([bytes,bytes]), Buffer.alloc(bytes.length)]) {
    const { updates, directory } = await setup(t, () => new Response(invalid))
    await updates.check()
    assert.equal(updates.status.phase, 'error')
    assert.deepEqual(await readdir(directory), [])
  }
})

test('restricts redirects to GitHub asset servers and never forwards access credentials', async t => {
  const cdn = 'https://release-assets.githubusercontent.com/download'
  const token = 'github_pat_' + 'x'.repeat(28)
  const { updates, calls, deps, states, directory } = await setup(t, url => url === cdn
    ? new Response(bytes) : Response.redirect(cdn, 302))
  await updates.setAccess(token)
  assert.equal(updates.status.phase, 'ready')
  assert.equal(calls[0].options.headers.Authorization, 'Bearer ' + token)
  assert.equal(calls[1].options.redirect, 'manual')
  assert.equal(calls[2].options.headers, undefined)
  assert.equal(calls[2].options.redirect, 'error')
  assert.ok(!JSON.stringify(states).includes(token))
  assert.ok(!(await readFile(join(directory,'github.bin'))).includes(token))
  const restarted = new WindowsUpdates(deps)
  await restarted.init()
  await restarted.check()
  assert.equal(calls[3].options.headers.Authorization, 'Bearer ' + token)
  await restarted.setAccess(null)
  assert.equal(restarted.status.connected, false)
  assert.deepEqual(await readdir(directory), [])
  for (const url of ['http://release-assets.githubusercontent.com/insecure','https://objects.githubusercontent.com.invalid/fake','https://example.com/']) {
    const result = await setup(t, () => Response.redirect(url, 302))
    await result.updates.check()
    assert.equal(result.updates.status.phase, 'error')
    assert.equal(result.calls.length, 2)
  }
})

test('private access, an offline check and errors protecting credentials fail safely', async t => {
  const { updates, directory, deps } = await setup(t, null, { request: async () => new Response(null,{status:404}) })
  await updates.check()
  assert.equal(updates.status.phase, 'access')
  deps.request = async () => { throw Error('private/details') }
  await updates.check()
  assert.equal(updates.status.phase, 'error')
  assert.doesNotMatch(updates.status.message, /private/)
  deps.request = async () => Response.json(release)
  deps.encrypt = async () => { throw Error('unavailable') }
  await updates.setAccess('github_pat_'+'y'.repeat(30))
  assert.equal(updates.status.phase, 'access')
  assert.equal(updates.status.connected, false)
  assert.deepEqual(await readdir(directory), [])
})

test('manual-only preference survives restart, manual check still works, older release does not install', async t => {
  const { updates, deps, calls } = await setup(t, null, { installed:'2.0.0' })
  await updates.setAutomatic(false)
  const next = new WindowsUpdates(deps)
  await next.init()
  assert.equal(next.status.automatic,false)
  assert.equal(calls.length,0)
  await next.check()
  assert.equal(next.status.phase,'current')
  assert.equal(calls.length,1)
  await next.setAutomatic(true)
  assert.equal(calls.length,2)
  assert.equal(next.status.automatic,true)
})
