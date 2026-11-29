@echo off
rem One time only: connects this folder to github.com/Raidex81/daybook.
cd /d "%~dp0\.."
if exist .git (
  echo This folder is already connected to GitHub.
  git remote -v
  pause
  exit /b
)
git init -b main || goto :err
git remote add origin https://github.com/Raidex81/daybook.git || goto :err
git fetch origin || goto :err
git reset origin/main || goto :err
git checkout -- .github || goto :err
echo.
echo Connected. Changes not yet on GitHub:
git status --short
pause
exit /b
:err
echo Something went wrong. Take a screenshot of this window for Claude.
pause
