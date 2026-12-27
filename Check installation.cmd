@echo off
setlocal
cd /d "%~dp0"
call "Start JBTick.cmd" --check
if errorlevel 1 exit /b 1
pause
