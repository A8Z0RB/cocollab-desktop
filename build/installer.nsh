!macro customCheckAppRunning
  ; Cleanly terminate Cocollab and any lingering headless node/CUA child processes
  nsExec::ExecToStack '"$SYSDIR\taskkill.exe" /F /T /IM "${APP_EXECUTABLE_FILENAME}"'
  Pop $0
  Pop $1
  nsExec::ExecToStack '"$SYSDIR\taskkill.exe" /F /IM "dsh-cua-windows.exe"'
  Pop $0
  Pop $1
  Sleep 500
!macroend
