@echo off
setlocal
cd /d "%~dp0"
if exist "runtime\python.exe" (
    "runtime\python.exe" launch.py %1
    if errorlevel 1 goto failed
    exit /b 0
)
rem Source checkout. The portable package above needs no setup or downloads.
where uv >nul 2>&1 || goto tools
where npm >nul 2>&1 || goto tools
pushd frontend
call npm ci
if errorlevel 1 goto failed
call npm run build
if errorlevel 1 goto failed
popd
uv run --frozen --no-dev --python 3.13 python launch.py %1
if errorlevel 1 goto failed
exit /b 0
:tools
echo This is the source version. Use the Windows portable ZIP for one-click startup.
echo Developers need uv and Node.js 22.12+ with npm on PATH.
:failed
echo Could not start JBTick. Check the message above. If already open, visit http://127.0.0.1:8765/
pause
exit /b 1
