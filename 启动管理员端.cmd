@echo off
chcp 65001 >nul
set "APP_DIR=%~dp0program"
set "APP_PORT=3017"
if not exist "%APP_DIR%\package.json" (
  echo Program folder not found.
  pause
  exit /b 1
)
set "NODE_EXE=C:\Users\Administrator\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
cd /d "%APP_DIR%"
set AICOMIC_MOCK_MODE=1
set AICOMIC_ENFORCE_VIDEO_QA=0
set DATABASE_URL=file:./data/aicomic.db
powershell -NoProfile -ExecutionPolicy Bypass -Command "$port=[int]$env:APP_PORT; $url=\"http://localhost:$port/zh/admin/login?next=/zh/admin/control\"; $health=\"http://localhost:$port/zh\"; $ready=$false; try { $r=Invoke-WebRequest -Uri $health -UseBasicParsing -TimeoutSec 3; $ready=$r.StatusCode -ge 200 } catch { $ready=$false }; if (-not $ready) { $listeners=Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue; foreach ($listener in $listeners) { try { Stop-Process -Id $listener.OwningProcess -Force -ErrorAction Stop } catch {} }; Remove-Item -LiteralPath (Join-Path $env:APP_DIR '.desktop-next.err.log') -Force -ErrorAction SilentlyContinue; Remove-Item -LiteralPath (Join-Path $env:APP_DIR '.desktop-next.out.log') -Force -ErrorAction SilentlyContinue; Start-Process -FilePath $env:NODE_EXE -ArgumentList \"node_modules\next\dist\bin\next dev -p $port\" -WorkingDirectory $env:APP_DIR -RedirectStandardOutput (Join-Path $env:APP_DIR '.desktop-next.out.log') -RedirectStandardError (Join-Path $env:APP_DIR '.desktop-next.err.log') -WindowStyle Hidden }; for ($i=0; $i -lt 75; $i++) { try { $r=Invoke-WebRequest -Uri $health -UseBasicParsing -TimeoutSec 3; if ($r.StatusCode -ge 200) { $ready=$true; break } } catch { Start-Sleep -Seconds 1 } }; if ($ready) { Start-Process $url } else { Start-Process (Join-Path $env:APP_DIR '.desktop-next.err.log'); Write-Host 'AI Comic Workbench failed to start. Please send the log content to Codex.'; pause }"
