Unicode true
SetCompressor /SOLID lzma
!include "MUI2.nsh"
!include "FileFunc.nsh"
!include "x64.nsh"

!define APPNAME "Aestmo Returns Recorder"
!define EXENAME "Aestmo Returns Recorder.exe"
!define VERSION "1.10.0"
!define UNKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\AestmoReturnsRecorder"

Name "${APPNAME}"
!ifndef ARCH
  !define ARCH "x64"
!endif
!if "${ARCH}" == "ia32"
  !define SRC "dist\win-ia32-unpacked"
  OutFile "dist\Aestmo-Returns-Recorder-Setup-${VERSION}-32bit.exe"
!else
  !define SRC "dist\win-unpacked"
  OutFile "dist\Aestmo-Returns-Recorder-Setup-${VERSION}.exe"
!endif
InstallDir "$LOCALAPPDATA\Programs\${APPNAME}"
InstallDirRegKey HKCU "Software\Aestmo\ReturnsRecorder" "InstallDir"
RequestExecutionLevel user
BrandingText "Aestmo"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "${APPNAME}"
VIAddVersionKey "CompanyName" "Aestmo"
VIAddVersionKey "FileDescription" "${APPNAME} Setup"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "Aestmo"

!define MUI_ICON "build\icon.ico"
!define MUI_UNICON "build\icon.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "Install ${APPNAME}"
!define MUI_WELCOMEPAGE_TEXT "Scan return labels, record the packet opening on the webcam, mark Wrong / Damaged / Missing and raise claims on Flipkart, Amazon and Meesho.$\r$\n$\r$\nClose the app before installing an update. Your records and videos are kept."
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXENAME}"
!define MUI_FINISHPAGE_RUN_TEXT "Open ${APPNAME} now"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

Function .onInit
!if "${ARCH}" != "ia32"
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "This PC has 32-bit Windows.$\r$\nPlease use the 32-bit setup: Aestmo-Returns-Recorder-Setup-${VERSION}-32bit.exe"
    Abort
  ${EndIf}
!endif
FunctionEnd

Section "Install"
  ; stop a running copy so files can be replaced
  nsExec::Exec 'taskkill /F /IM "${EXENAME}"'
  Sleep 800
  SetOutPath "$INSTDIR"
  RMDir /r "$INSTDIR\resources"
  File /r "${SRC}\*.*"
  File "build\icon.ico"
  WriteUninstaller "$INSTDIR\Uninstall.exe"

  CreateDirectory "$SMPROGRAMS\${APPNAME}"
  CreateShortCut "$SMPROGRAMS\${APPNAME}\${APPNAME}.lnk" "$INSTDIR\${EXENAME}" "" "$INSTDIR\icon.ico"
  CreateShortCut "$SMPROGRAMS\${APPNAME}\Uninstall ${APPNAME}.lnk" "$INSTDIR\Uninstall.exe"
  CreateShortCut "$DESKTOP\${APPNAME}.lnk" "$INSTDIR\${EXENAME}" "" "$INSTDIR\icon.ico"

  WriteRegStr HKCU "Software\Aestmo\ReturnsRecorder" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "${UNKEY}" "DisplayName" "${APPNAME}"
  WriteRegStr HKCU "${UNKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNKEY}" "Publisher" "Aestmo"
  WriteRegStr HKCU "${UNKEY}" "DisplayIcon" "$INSTDIR\icon.ico"
  WriteRegStr HKCU "${UNKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${UNKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNKEY}" "NoRepair" 1
SectionEnd

Function .onInstSuccess
  ; auto-update: setup runs silently with /RELAUNCH, so reopen the app afterwards
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/RELAUNCH" $1
  IfErrors +2
  Exec '"$INSTDIR\${EXENAME}"'
FunctionEnd

Section "Uninstall"
  nsExec::Exec 'taskkill /F /IM "${EXENAME}"'
  Sleep 800
  Delete "$DESKTOP\${APPNAME}.lnk"
  RMDir /r "$SMPROGRAMS\${APPNAME}"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${UNKEY}"
  DeleteRegKey HKCU "Software\Aestmo\ReturnsRecorder"
  ; videos in Documents\Aestmo Returns and app records are NOT deleted
SectionEnd
