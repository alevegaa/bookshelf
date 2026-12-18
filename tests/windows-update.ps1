# Exercise the packaged NSIS installer only on a fresh Windows CI runner.
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted') {
    throw 'This test requires a disposable GitHub-hosted runner.'
}
$version = (Get-Content -Raw package.json | ConvertFrom-Json).version
$setup = (Get-Item "release/BookShelf Setup $version.exe").FullName
$destination = Join-Path $env:RUNNER_TEMP 'BookShelf'
$exe = Join-Path $destination 'BookShelf.exe'
$library = Join-Path $env:APPDATA 'BookShelf/library'
$catalog = Join-Path $library 'catalog.json'
if ((Test-Path $library) -or (Test-Path $destination)) { throw 'Expected a clean runner.' }

function Invoke-BookShelfInstaller([string]$Path, [string[]]$Flags) {
    $process = Start-Process -FilePath $Path -ArgumentList $Flags -PassThru
    if (-not $process.WaitForExit(120000)) { throw 'Installer did not finish in two minutes.' }
    if ($process.ExitCode -ne 0) { throw "Installer failed with exit code $($process.ExitCode)." }
    if (-not (Test-Path $exe)) { throw "Missing application at $exe." }
}

Invoke-BookShelfInstaller $setup @('/S', "/D=$destination")
New-Item -ItemType Directory -Path $library -Force | Out-Null
Set-Content -Path $catalog -Value '{"version":2,"books":[],"collections":[]}' -Encoding utf8
$before = (Get-FileHash $catalog).Hash
$cache = Join-Path $env:APPDATA 'BookShelf/updates'
New-Item -ItemType Directory -Path $cache -Force | Out-Null
$cached = Join-Path $cache 'BookShelf-update.exe'
Copy-Item $setup $cached
Invoke-BookShelfInstaller $cached @('--updated', '/S')
if ((Get-FileHash $catalog).Hash -ne $before) { throw 'The catalog changed during the update.' }
if (Test-Path (Join-Path $env:APPDATA 'BookShelf/library-before-install')) { throw 'Library moved during the update.' }
if (-not (Test-Path (Join-Path $destination 'resources/BookShelfSpeech.exe'))) { throw 'Missing local speech helper.' }
Write-Host "Verified silent update of BookShelf $version with the original library and custom installation directory."
Set-Content -Path release/SHA256.txt -Value (Get-FileHash $setup -Algorithm SHA256).Hash -Encoding ascii

# Exercise the compiled readers in an isolated profile on this Windows runner.
npm run test:reader
if ($LASTEXITCODE -ne 0) { throw 'Reader UI checks failed.' }
