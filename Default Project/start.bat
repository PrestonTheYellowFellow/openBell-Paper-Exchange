@echo off
setlocal
cd /d "%~dp0"
title OpenBell - Paper Exchange

if not exist ".runtime\node.exe" (
  echo.
  echo  OpenBell could not find its bundled Node runtime at .runtime\node.exe
  echo  Please re-download the project folder so the .runtime directory is included.
  echo.
  pause
  exit /b 1
)

echo.
echo  Starting OpenBell - Paper Exchange...
echo  The game will open in your browser. Keep this window open while you play.
echo  Press Ctrl+C to stop the server.
echo.

".runtime\node.exe" server.js
if errorlevel 1 (
  echo.
  echo  OpenBell stopped unexpectedly. See the message above for details.
  pause
)
endlocal
