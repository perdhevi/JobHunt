# Builds the React app, embeds it, and produces bin\jobhunt.exe.
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Push-Location (Join-Path $root "web")
try {
    if (-not (Test-Path node_modules)) { npm ci; if ($LASTEXITCODE) { exit 1 } }
    npm run build; if ($LASTEXITCODE) { exit 1 }
} finally { Pop-Location }
Push-Location $root
try {
    $commit = (git rev-parse --short HEAD 2>$null)
    if (-not $commit) { $commit = "dev" }
    elseif (git status --porcelain 2>$null) { $commit += "-dirty" }
    $built = Get-Date -Format "yyyy-MM-dd"
    go build -ldflags "-X main.commit=$commit -X main.built=$built" -o bin\jobhunt.exe .\cmd\jobhunt; if ($LASTEXITCODE) { exit 1 }
} finally { Pop-Location }
Write-Host "Built bin\jobhunt.exe"
