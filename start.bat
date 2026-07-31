@echo off
cd /d "%~dp0"
title Krinzhometr

where node >nul 2>nul
if errorlevel 1 goto no_node

if not exist node_modules goto install
goto run

:install
echo Installing dependencies. First run only, please wait...
echo.
call npm install
echo.
goto run

:run
echo.
echo ============================================
echo   Krinzhometr is running (LIVE mode).
echo   Overlay:   http://localhost:3000
echo   Settings:  http://localhost:3000/settings
echo.
echo   Set your Twitch channel in Settings if the
echo   window says the channel is not set.
echo   To stop: just close this window.
echo ============================================
echo.
call npm start
pause
exit /b

:no_node
echo.
echo [!] Node.js not found.
echo     Install it from https://nodejs.org  - green LTS button.
echo.
pause
exit /b
