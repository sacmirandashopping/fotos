@echo off
cd /d "%~dp0"
title Atualizacao rapida - Grupo Miranda

echo ==========================================
echo   ATUALIZACAO RAPIDA POR SKU
echo ==========================================
echo.
set /p SKU=Digite o SKU que recebeu fotos (separe varios por virgula): 

if "%SKU%"=="" (
  echo.
  echo Nenhum SKU informado.
  pause
  exit /b 1
)

echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0atualizar_sku.ps1" -Sku "%SKU%"

if errorlevel 1 (
  echo.
  echo Erro ao atualizar o SKU.
  pause
  exit /b 1
)

echo.
echo Pronto. Recarregue a pagina do Miranda.
pause
