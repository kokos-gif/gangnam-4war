@echo off
rem =====================================================================
rem  Gangnam War - TEST SERVER launcher (double-click me)
rem  Starts the dev server on 8124 and opens the test page in the browser.
rem  Close this window to stop the server.
rem  ASCII only on purpose - Korean text breaks under some console codepages.
rem =====================================================================
title Gangnam War - TEST SERVER (8124)
cd /d "%~dp0"
echo ==========================================================
echo   TEST SERVER   http://localhost:8124/index_test.html
echo   The browser opens by itself in about 2 seconds.
echo   TO STOP: just close this window.
echo   Do NOT type anything in here.
echo ==========================================================
echo.
start "" powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 2; Start-Process 'http://localhost:8124/index_test.html'"
node server.js --dev
echo.
echo Server stopped. (If it failed instantly, port 8124 is probably already in use.)
pause
