param([ValidateSet('up','down','reset','logs','status')][string]$Action = 'up')
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
Push-Location (Split-Path -Parent $PSScriptRoot)
try {
  if ($Action -eq 'up') {
    & node.exe scripts/setup.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Environment setup failed.' }
  }
  [string[]]$composeArgs = @(switch ($Action) {
    'up' { @('up', '--build', '-d') }
    'down' { @('down') }
    'reset' { @('run', '--rm', 'migrate', 'node', 'dist/demo/seed.js', '--reset') }
    'logs' { @('logs', '--tail', '80') }
    'status' { @('ps', '-a') }
  })
  if (Get-Command docker -ErrorAction SilentlyContinue) { & docker compose @composeArgs }
  else { & wsl.exe -d Ubuntu -- docker compose @composeArgs }
  if ($LASTEXITCODE -ne 0) { throw "Local action failed: $Action" }
} finally { Pop-Location }
