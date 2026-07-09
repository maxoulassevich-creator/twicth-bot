@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Кринжометр — демо
echo ============================================
echo   КРИНЖОМЕТР — демо-режим (без стрима)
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

echo Кринжометр запущен!
echo Открой в браузере:  http://localhost:3000
echo Чтобы остановить — просто закрой это окно.
echo.
call npm run demo
pause
