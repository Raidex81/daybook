@echo off
rem Starts Daybook from the source code (installs what it needs the first time).
cd /d "%~dp0\.."
if not exist node_modules (
  echo Installing Daybook's building blocks (first time only)...
  call npm.cmd install || goto :err
)
call npm.cmd start
exit /b
:err
echo Something went wrong. Take a screenshot of this window for Claude.
pause
