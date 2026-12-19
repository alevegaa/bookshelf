// Run only on a fresh macOS CI machine, using the copy taken from the DMG.
const assert = require('node:assert/strict')
const { spawn } = require('node:child_process')
const { mkdtempSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const { setTimeout: delay } = require('node:timers/promises')

async function testLaunch() {
  assert.equal(process.platform, 'darwin')
  assert.equal(process.env.RUNNER_ENVIRONMENT, 'github-hosted')
  const profile = mkdtempSync(join(tmpdir(), 'mac-launch-'))
  const child = spawn(process.argv[2], ['--user-data-dir=' + profile,
    '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0'])
  child.stdout.pipe(process.stdout)
  const timeout = setTimeout(() => child.kill('SIGKILL'), 60000)
  let socket
  try {
    let port
    let log = ''
    child.stderr.on('data', data => {
      log += data
      port = log.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/)?.[1]
    })
    let page
    for (let i = 0; i < 200 && !page; i++) {
      if (child.exitCode !== null || child.signalCode) break
      await delay(200)
      if (!port) continue
      const targets = await fetch('http://127.0.0.1:' + port + '/json/list').then(r => r.json())
      page = targets.find(t => t.type === 'page' && t.url.endsWith('/dist/index.html'))
    }
    assert.ok(page, 'No application window. ' + log.slice(-3000))
    socket = new WebSocket(page.webSocketDebuggerUrl)
    const result = await new Promise((resolve, reject) => {
      socket.onclose = () => reject(new Error('Window closed before loading'))
      socket.onerror = () => reject(new Error('Cannot inspect app window'))
      // The target may be listed before Chromium replaces about:blank.
      // Poll from the test process so a navigation cannot discard the wait.
      let id = 0
      const inspect = () => {
        if (socket.readyState !== WebSocket.OPEN) return
        socket.send(JSON.stringify({
          id: ++id, method: 'Runtime.evaluate', params: {
            awaitPromise: true, returnByValue: true,
            expression: `(async () => {
              if (document.readyState !== 'complete' ||
                  !document.querySelector('.app-shell .sidebar button[aria-label="Buscar en libros"]')) return null
              return [await window.bookshelf.getVersion(), await window.bookshelf.listCollections()]
            })()`
          }
        }))
      }
      socket.onmessage = event => {
        const response = JSON.parse(event.data)
        if (response.id !== id) return
        if (id < 100 && (response.error?.message === 'Execution context was destroyed.' ||
            response.result?.result?.value === null)) {
          setTimeout(inspect, 150)
        } else resolve(response)
      }
      socket.onopen = inspect
    })
    assert.equal(result.result?.result?.value?.[0], require('../package.json').version, JSON.stringify(result))
    assert.ok(Array.isArray(result.result.result.value[1]))
    console.log('Verified the installed app, library and renderer on', process.arch)
  } finally {
    clearTimeout(timeout)
    socket?.close()
    child.kill('SIGKILL')
  }
}
testLaunch().catch(error => { console.error(error); process.exitCode = 1 })
