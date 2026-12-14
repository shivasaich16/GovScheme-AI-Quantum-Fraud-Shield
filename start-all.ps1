$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$aiDir = Join-Path $root 'ai_engine'
$serverDir = Join-Path $root 'server'
$frontendDir = Join-Path $root 'frontend'
$pythonExe = Join-Path $aiDir '.venv\Scripts\python.exe'

if (-not (Test-Path $pythonExe)) {
    throw "Python virtual environment not found at $pythonExe. Create it and install ai_engine\requirements.txt first."
}
if (-not (Test-Path (Join-Path $serverDir 'node_modules'))) {
    throw "Server dependencies are missing. Run 'npm install' inside the server folder first."
}
if (-not (Test-Path (Join-Path $frontendDir 'node_modules'))) {
    throw "Frontend dependencies are missing. Run 'npm install' inside the frontend folder first."
}

Write-Host '1/3 Starting FastAPI AI + Qiskit Engine (port 8000)...' -ForegroundColor Cyan
Start-Process -FilePath $pythonExe `
    -ArgumentList @('-m','uvicorn','main:app','--host','127.0.0.1','--port','8000') `
    -WorkingDirectory $aiDir

$aiReady = $false
for ($i = 0; $i -lt 90; $i++) {
    Start-Sleep -Seconds 1
    try {
        $health = Invoke-RestMethod -Uri 'http://127.0.0.1:8000/health' -TimeoutSec 3
        if ($health.status -eq 'online') {
            $aiReady = $true
            break
        }
    } catch {
        # The model training step can take a little while on first startup.
    }
}
if (-not $aiReady) {
    throw 'FastAPI did not become healthy within 90 seconds. Check the AI Engine terminal before continuing.'
}

Write-Host '2/3 AI Engine is healthy. Starting Node.js + MongoDB gateway (port 4000)...' -ForegroundColor Cyan
Start-Process -FilePath 'powershell.exe' `
    -ArgumentList @('-NoExit','-Command',"Set-Location -LiteralPath '$serverDir'; npm start") `
    -WorkingDirectory $serverDir

Start-Sleep -Seconds 3
Write-Host '3/3 Starting React dashboard (port 5173)...' -ForegroundColor Cyan
Start-Process -FilePath 'powershell.exe' `
    -ArgumentList @('-NoExit','-Command',"Set-Location -LiteralPath '$frontendDir'; npm run dev") `
    -WorkingDirectory $frontendDir

Write-Host ''
Write-Host 'Launch commands sent. Keep the service windows open.' -ForegroundColor Green
Write-Host 'Dashboard:      http://localhost:5173'
Write-Host 'Backend health: http://localhost:4000/api/health'
Write-Host 'AI health:      http://127.0.0.1:8000/health'
