@echo off
cd /d "%~dp0"
title Krinzhometr

where node >nul 2>nul
if errorlevel 1 goto no_node

if not exist node_modules goto install
goto check_env

:install
echo Installing dependencies. First run only, please wait...
echo.
call npm install
echo.
goto check_env

:check_env
if not exist .env goto no_env
goto run

:run
echo.
echo ============================================
echo   Krinzhometr is running.
echo   Open in your browser:  http://localhost:3000
echo   To stop: just close this window.
echo ============================================
echo.
call npm start
pause
exit /b

:no_env
echo.
echo [!] File .env not found - Twitch channel is not set.
echo     1. Copy the file  .env.example  and rename the copy to  .env
echo     2. Open .env with Notepad and write:  TWITCH_CHANNEL=your_channel
echo.
echo     Starting DEMO mode for now so you can see the wheel...
echo.
call npm run demo
pause
exit /b

:no_node
echo.
echo [!] Node.js not found.
echo     Install it from https://nodejs.org  - green LTS button.
echo.
pause
exit /b
