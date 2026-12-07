@echo off
title Retro TV - check my shows
cd /d "%~dp0"
if not exist node_modules call npm install --no-audit --no-fund
call npm run scan
pause
