@echo off
rem Abre o Slinky Desktop como se fosse a primeira vez: dados do app zerados e Claude Code deslogado.
rem Nao mexe na sua conta nem em ~/.claude. A cada abertura, tudo deste modo e apagado de novo.
set SLINKY_FRESH=1
if exist "%~dp0dist\win-unpacked\Slinky Desktop.exe" (
  start "" "%~dp0dist\win-unpacked\Slinky Desktop.exe"
) else (
  start "" /D "%~dp0" cmd /c "npm start"
)
