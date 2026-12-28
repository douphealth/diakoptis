@echo off
chcp 65001 >nul
if not exist "%~dp0windows\start.ps1" (
  echo Πρώτα αποσυμπίεσε όλο τον φάκελο και άνοιξε ξανά το Start.
  echo Please unzip the whole folder first, then open Start again.
  pause
  exit /b 1
)
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0windows\start.ps1" %*
if errorlevel 1 pause
