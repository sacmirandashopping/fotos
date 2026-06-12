@echo off
cd /d "%~dp0"
echo Atualizando lista.xml pelo modo rapido...

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0atualizar_lista.ps1"

if errorlevel 1 (
  echo.
  echo Erro ao atualizar a lista.
  pause
  exit /b 1
)

echo.
echo Processo finalizado!
echo Atualize a pagina do Miranda com Ctrl+F5 caso ela ja esteja aberta.
pause
