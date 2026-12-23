@echo off
setlocal
if not exist "%~dp0Ayah Timing.exe" (
  echo Extract the full ZIP, then open this launcher next to Ayah Timing.exe.
  pause
  exit /b 1
)
start "" /D "%~dp0." "%~dp0Ayah Timing.exe"
if errorlevel 1 pause
