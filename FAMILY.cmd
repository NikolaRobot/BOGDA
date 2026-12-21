@echo off
cd /d "%~dp0server"
node -e "process.exit(Number(process.versions.node.split('.')[0])>=24?0:1)"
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
node app.mjs local
pause
