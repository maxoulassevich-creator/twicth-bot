@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Кринжометр
echo ============================================
echo   КРИНЖОМЕТР — боевой режим (реальный чат)
echo ============================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [!] Node.js не найден.
  echo     Установи его с https://nodejs.org  (зелёная кнопка LTS),
  echo     затем запусти этот файл ещё раз.
  echo.
  pause
  exit /b
)

if not exist node_modules (
  echo Устанавливаю зависимости (только в первый раз, ~30 секунд)...
  echo.
  call npm install
  echo.
)

if not exist .env (
  echo [!] Файл .env не найден — не указан канал Twitch.
  echo     1) Скопируй файл  .env.example  и назови копию  .env
  echo     2) Открой .env блокнотом и впиши:  TWITCH_CHANNEL=твой_канал
  echo.
  echo     А пока запускаю ДЕМО-режим, чтобы ты увидел колесо...
  echo.
  call npm run demo
  pause
  exit /b
)

echo Кринжометр запущен!
echo Открой в браузере:  http://localhost:3000
echo Чтобы остановить — просто закрой это окно.
echo.
call npm start
pause
