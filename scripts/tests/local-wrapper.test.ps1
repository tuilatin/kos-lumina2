$ErrorActionPreference = 'Stop'
$wrapper = Join-Path (Split-Path -Parent $PSScriptRoot) 'local.ps1'

# Stub external commands so every action can be tested without stopping containers
# or resetting a database. Each test runs in this disposable PowerShell process.
function global:Get-Command {
  param([string]$Name, [string]$ErrorAction)
  if ($Name -ne 'docker') { throw "Unexpected command lookup: $Name" }
  if ($global:WrapperTestBackend -eq 'docker') { return [pscustomobject]@{ Name = 'docker' } }
}
function global:docker { $global:WrapperTestArguments = @($args); $global:LASTEXITCODE = 0 }
function global:wsl.exe { $global:WrapperTestArguments = @($args); $global:LASTEXITCODE = 0 }
function global:node.exe { $global:LASTEXITCODE = 0 }

$cases = @{
  up = @('up', '--build', '-d')
  down = @('down')
  reset = @('run', '--rm', 'migrate', 'node', 'dist/demo/seed.js', '--reset')
  logs = @('logs', '--tail', '80')
  status = @('ps', '-a')
}
foreach ($backend in @('docker', 'wsl')) {
  $global:WrapperTestBackend = $backend
  foreach ($action in @('up', 'down', 'reset', 'logs', 'status')) {
    $global:WrapperTestArguments = @()
    & $wrapper $action
    $expected = @('compose') + $cases[$action]
    # PowerShell consumes the -- separator when the native executable is mocked
    # by a function. The real wsl.exe receives it as its command separator.
    if ($backend -eq 'wsl') { $expected = @('-d', 'Ubuntu', 'docker') + $expected }
    $actualJson = ConvertTo-Json -InputObject @($global:WrapperTestArguments) -Compress
    $expectedJson = ConvertTo-Json -InputObject @($expected) -Compress
    if ($actualJson -ne $expectedJson) { throw "${backend}/${action}: expected $expectedJson; got $actualJson" }
    Write-Host "PASS: ${backend}/${action} preserves arguments"
  }
}
