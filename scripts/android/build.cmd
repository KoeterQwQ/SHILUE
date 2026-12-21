@echo off
rem 「拾略」Android debug APK 一键构建入口（等价于 scripts\android\build.ps1）。
rem 用法: scripts\android\build.cmd [-Offline] [-Clean] [-SkipVerify] [-JdkHome <dir>]
setlocal
set "SCRIPT_DIR=%~dp0"
where pwsh >nul 2>nul
if %errorlevel%==0 (
  pwsh -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%SCRIPT_DIR%build.ps1" %*
) else (
  powershell -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%SCRIPT_DIR%build.ps1" %*
)
exit /b %errorlevel%
