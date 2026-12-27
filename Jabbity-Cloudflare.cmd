@echo off
setlocal
where pwsh.exe >nul 2>&1
if errorlevel 1 (
  powershell.exe -NoProfile -File "%~dp0Jabbity-Cloudflare.ps1"
) else (
  pwsh.exe -NoProfile -File "%~dp0Jabbity-Cloudflare.ps1"
)
set "result=%errorlevel%"
echo.
pause
exit /b %result%
