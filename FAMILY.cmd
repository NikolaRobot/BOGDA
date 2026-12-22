@echo off
setlocal
cd /d "%~dp0server"
set "BOGDA_LISTEN=127.0.0.1"
set "NODE_BIN=node"
if exist "%~dp0runtime\node.exe" set "NODE_BIN=%~dp0runtime\node.exe"
"%NODE_BIN%" -e "process.exit(Number(process.versions.node.split('.')[0])>=24?0:1)"
if errorlevel 1 (
 echo Install Node.js 24 from https://nodejs.org/
 pause
 exit /b 1
)
if not exist "node_modules\@simplewebauthn\server\package.json" (
 call npm ci --ignore-scripts --no-audit --no-fund
 if errorlevel 1 (
  echo Could not install server dependencies.
  pause
  exit /b 1
 )
)
set "BOGDA_ORIGIN=http://localhost:8787"
set "BOGDA_DATA=%LOCALAPPDATA%\BOGDA24\data"
if /I "%~1"=="admin" (
 "%NODE_BIN%" app.mjs local-admin
 echo Open http://localhost:8787/admin in a separate browser profile.
 pause
 exit /b
)
"%NODE_BIN%" app.mjs local
pause
