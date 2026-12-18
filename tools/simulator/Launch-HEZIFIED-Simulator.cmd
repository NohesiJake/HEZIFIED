@echo off
title HEZIFIED v0.3.2-beta - offline simulator
cd /d "%~dp0"
where node.exe >nul 2>nul || (echo Node.js is required. & pause & exit /b 1)
node server.js --open
if errorlevel 1 pause
