@echo off
setlocal
cd /d "%~dp0"
if not exist ".env" (
 echo Copy your existing .env into this folder. See README.md
 pause
 exit /b 1
)
if not exist "node_modules\express-mysql-session\package.json" (
 call npm ci --omit=dev
 if errorlevel 1 goto done
)
call npm start
:done
pause
