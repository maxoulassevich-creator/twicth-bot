@echo off
cd /d "%~dp0"
title Krinzhometr demo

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
echo   Krinzhometr is running.
echo   Open in your browser:  http://localhost:3000
echo   To stop: just close this window.
echo ============================================
echo.
call npm run demo
pause
exit /b

:no_node
echo.
echo [!] Node.js not found.
echo     Install it from https://nodejs.org  - green LTS button,
echo     then run this file again.
echo.
pause
exit /b
