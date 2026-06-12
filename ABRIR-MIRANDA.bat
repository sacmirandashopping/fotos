@echo off
cd /d "%~dp0"
title Grupo Miranda

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0abrir_miranda.ps1"

if errorlevel 1 (
  echo.
  echo Nao foi possivel abrir o Miranda.
  pause
)
