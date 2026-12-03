@echo off
setlocal
cd /d "%~dp0"
set "CLASSROOM_NODE=%CODEX_MCP_NODE_PATH%"
if not exist "%CLASSROOM_NODE%" if exist ".tools\runtime-path.txt" set /p CLASSROOM_NODE=<".tools\runtime-path.txt"
if not exist "%CLASSROOM_NODE%" for /f "delims=" %%N in ('where.exe node.exe 2^>nul') do set "CLASSROOM_NODE=%%N"
if not exist "%CLASSROOM_NODE%" (
  echo Install Node.js 22 or later, then try again.
  pause
  exit /b 1
)
"%CLASSROOM_NODE%" scripts\start-local.cjs %1
if errorlevel 1 pause

