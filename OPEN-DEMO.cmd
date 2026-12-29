@echo off
rem Double-click to open the demo. It builds the app if needed, starts it and opens the browser.
rem Leave this window open while you use the demo; close it to stop.
cd /d "%~dp0"
title BRAC district app demo
node mocks\demo.mjs --open
if errorlevel 1 pause
