@echo off
rem Double-click to start the City Bus booth (offline). Keep the black window open while the booth runs.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1"
