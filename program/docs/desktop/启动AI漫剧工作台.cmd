@echo off
chcp 65001 >nul
set "APP_DIR=%~dp0program"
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
powershell -NoProfile -ExecutionPolicy Bypass -Command "if (-not (Test-NetConnection -ComputerName localhost -Port 3000 -InformationLevel Quiet)) { Start-Process -FilePath $env:NODE_EXE -ArgumentList 'node_modules\next\dist\bin\next dev -p 3000' -WorkingDirectory $env:APP_DIR -WindowStyle Minimized; Start-Sleep -Seconds 8 }; Start-Process 'http://localhost:3000/zh'"
