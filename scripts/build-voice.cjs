// The Windows speech helper is built from source with the system .NET Framework.
// It has no dependency on a separate runtime installer or a command shell.
if (process.platform !== 'win32') process.exit(0)
const {execFileSync} = require('node:child_process')
const {existsSync, readdirSync} = require('node:fs')
const {join} = require('node:path')
const root = join(process.env.SystemRoot, 'Microsoft.NET')
const framework = join(root, 'Framework64', 'v4.0.30319')
const candidates = [join(framework, 'WPF', 'System.Speech.dll')]
for (const cache of ['GAC_MSIL', 'GAC_64']) {
  const dir = join(root, 'assembly', cache, 'System.Speech')
  if (existsSync(dir)) {
    for (const version of readdirSync(dir).filter(v => v.startsWith('v4.'))) {
      candidates.push(join(dir, version, 'System.Speech.dll'))
    }
  }
}
const speech = candidates.find(path => existsSync(path))
if (!speech) throw new Error('No se encontró System.Speech de .NET Framework para Windows.')
execFileSync(join(framework, 'csc.exe'), [
  '/nologo', '/target:exe', '/optimize+', '/platform:x64', '/reference:' + speech,
  '/out:' + join(__dirname, '..', 'dist-electron', 'BookShelfSpeech.exe'),
  join(__dirname, 'BookShelfSpeech.cs')
], {stdio:'inherit', windowsHide:true})
