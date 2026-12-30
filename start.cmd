@echo off
cd /d "%~dp0"
python -B web.py --open
if errorlevel 1 pause
