@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ==========================================
echo        GERMAX - INICIAR SITE LOCAL
echo ==========================================
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js nao encontrado. Instale Node.js 20 ou superior em https://nodejs.org/
  pause
  exit /b 1
)
if not exist node_modules (
  echo Instalando os componentes necessarios na primeira execucao...
  call npm install
  if errorlevel 1 (
    echo Nao foi possivel instalar as dependencias.
    pause
    exit /b 1
  )
)
echo.
echo Iniciando GERMAX. Mantenha esta janela aberta enquanto usa o site.
echo O navegador sera aberto em http://localhost:3000
start "" http://localhost:3000
call npm start
pause