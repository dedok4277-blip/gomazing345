@echo off
chcp 65001 >nul
title Gomazing 5.0
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js не установлен. Скачайте версию LTS: https://nodejs.org
  pause
  exit /b 1
)

if not exist ".env" (
  copy ".env.example" ".env" >nul
  echo Создан файл .env. Заполните в нём данные MySQL, PUBLIC_URL, SESSION_SECRET и пароль админа.
  start notepad ".env"
  echo После сохранения файла нажмите любую клавишу.
  pause
)

echo Проверка зависимостей...
call npm install --omit=dev --no-audit --no-fund --loglevel=error
if errorlevel 1 (
  echo Не удалось установить зависимости.
  pause
  exit /b 1
)

set NODE_ENV=production

:run
echo Запуск сайта. Остановить: Ctrl+C
node server.js
echo.
echo Сайт остановился. Если это ошибка, прочитайте текст выше.
choice /c YN /m "Запустить снова"
if errorlevel 2 exit /b
goto run
