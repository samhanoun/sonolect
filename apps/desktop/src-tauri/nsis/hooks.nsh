; What the installer of Sonolect does beside the one of Tauri.
;
; Tauri asks Windows who has the old program open, and gives up when one of
; them may not be closed. An antivirus is such a one: it can keep a program
; open for a long time, and an update then ends with "Insufficient
; permissions", with no Sonolect running. Windows lets a program that is open
; be renamed, so an update moves the old one aside first. Sonolect has ended
; by then: it starts this installer as the last thing it does.
;
; By hand, the same is done unless Sonolect runs: the new program would hand
; over to the old one. Then Tauri asks whether it may be closed.

; A file that cannot be written ends the installation. Skipped, as NSIS offers
; it otherwise, the program would be missing in what looks like a success.
AllowSkipFiles off

; Set by the installation below. This file is read before Tauri names the program,
; so the function at the end finds the names here.
Var Program
Var OldProgram
Var NewProgram
Var MovedAside
Var StartsAgain

!macro NSIS_HOOK_PREINSTALL
  StrCpy $Program "$INSTDIR\${MAINBINARYNAME}.exe"
  StrCpy $NewProgram "$INSTDIR\${MAINBINARYNAME}.new.exe"
  Delete "$INSTDIR\${MAINBINARYNAME}.old*.exe"
  Push $R0
  StrCpy $R0 0
  ${If} $UpdateMode = 1
    ClearErrors
    ${GetOptions} $InstallerArgs "/R" $StartsAgain
    ${If} ${Errors}
      StrCpy $StartsAgain ""
    ${Else}
      StrCpy $StartsAgain 1
    ${EndIf}
  ${ElseIf} ${FileExists} $Program
    ; 0 when it runs.
    nsis_tauri_utils::FindProcessCurrentUser "${MAINBINARYNAME}.exe"
    Pop $R0
  ${EndIf}
  ${If} $UpdateMode = 1
  ${OrIf} $R0 <> 0
    ; First beside the old one, and away again. When the disk is full, or no
    ; program may be written here, the update ends before it touched anything.
    File "/oname=${MAINBINARYNAME}.new.exe" "${MAINBINARYSRCPATH}"
    Delete $NewProgram
    StrCpy $OldProgram "$INSTDIR\${MAINBINARYNAME}.old.exe"
    ${If} ${FileExists} $OldProgram
      ; Something still runs from the one before, such as `--mcp`.
      Push $0
      System::Call "kernel32::GetTickCount() i .r0"
      StrCpy $OldProgram "$INSTDIR\${MAINBINARYNAME}.old$0.exe"
      Pop $0
    ${EndIf}
    ClearErrors
    Rename $Program $OldProgram
    ; If it could not be moved, Tauri looks who has it open, as always.
    ${IfNot} ${Errors}
      StrCpy $MovedAside 1
    ${EndIf}
  ${EndIf}
  Pop $R0
  ClearErrors
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ${If} ${FileExists} $Program
    ; What is still open goes with the next update.
    Delete "$INSTDIR\${MAINBINARYNAME}.old*.exe"
  ${ElseIf} $MovedAside = 1
    ; An antivirus took the new one away again.
    Rename $OldProgram $Program
  ${EndIf}
  Delete $NewProgram
  ; The taskbar keeps the icon of a program in its memory for as long as Windows
  ; runs, also when there is a new one in the file. It looks again after
  ; SHCNE_ASSOCCHANGED, here with SHCNF_FLUSH, and only then: to name the program
  ; or its shortcut with SHCNE_UPDATEITEM changes nothing in Windows 11.
  System::Call "shell32::SHChangeNotify(i 0x08000000, i 0x1000, p 0, p 0)"
  ${If} $StartsAgain = 1
    ; Tauri starts the new one with the words of the old one's start. They may
    ; hide it, or begin a recording. The user has just clicked in its window.
    StrCpy $CMDLINE '"$EXEPATH" /P /UPDATE /R'
  ${EndIf}
  ClearErrors
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ; Tauri has closed what ran from the program itself. An AI tool can still
  ; have `--mcp` running from the one before an update.
  Push $R0
  Push $R1
  Push $R2
  FindFirst $R0 $R1 "$INSTDIR\${MAINBINARYNAME}.old*.exe"
  ${DoWhile} $R1 != ""
    !insertmacro RestartManager_ShutdownFile "$INSTDIR\$R1" $R2
    FindNext $R0 $R1
  ${Loop}
  FindClose $R0
  Pop $R2
  Pop $R1
  Pop $R0
  Delete "$INSTDIR\${MAINBINARYNAME}.old*.exe"
  Delete "$INSTDIR\${MAINBINARYNAME}.new.exe"
  RMDir "$INSTDIR"
  ClearErrors
!macroend

; An update that fails leaves the user with the Sonolect they had. With a
; window, NSIS calls this once that is closed.
Function .onInstFailed
  Delete $NewProgram
  ${If} $MovedAside = 1
    Delete $Program
    Rename $OldProgram $Program
  ${EndIf}
  ${If} $StartsAgain = 1
    nsis_tauri_utils::RunAsUser $Program ""
  ${EndIf}
FunctionEnd
