!define APPNAME "AH TRADING"
!define COMPANYNAME "AH TRADERS"
!define DESCRIPTION "AH TRADING — Institutional Crypto, Forex & XAUUSD Terminal"
!define VERSION "1.0.0"

OutFile "dist\AH-TRADING-SETUP.exe"
InstallDir "$PROGRAMFILES64\AH TRADING"
RequestExecutionLevel admin

Page directory
Page instfiles

Section "Install"
  SetOutPath "$INSTDIR"
  File /r "dist\win-unpacked\*.*"
  
  CreateShortCut "$DESKTOP\AH TRADING.lnk" "$INSTDIR\ah.profir.exe" ""
  CreateDirectory "$SMPROGRAMS\AH TRADING"
  CreateShortCut "$SMPROGRAMS\AH TRADING\AH TRADING.lnk" "$INSTDIR\ah.profir.exe" ""
  CreateShortCut "$SMPROGRAMS\AH TRADING\Uninstall.lnk" "$INSTDIR\uninstall.exe" ""
  
  WriteUninstaller "$INSTDIR\uninstall.exe"
  
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\AH_TRADING" "DisplayName" "AH TRADING"
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\AH_TRADING" "UninstallString" "$INSTDIR\uninstall.exe"
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\AH_TRADING" "DisplayVersion" "${VERSION}"
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\AH_TRADING" "Publisher" "${COMPANYNAME}"
SectionEnd

Section "Uninstall"
  RMDir /r "$INSTDIR"
  Delete "$DESKTOP\AH TRADING.lnk"
  Delete "$SMPROGRAMS\AH TRADING\AH TRADING.lnk"
  Delete "$SMPROGRAMS\AH TRADING\Uninstall.lnk"
  RMDir "$SMPROGRAMS\AH TRADING"
  DeleteRegKey HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\AH_TRADING"
SectionEnd
