; Windows installer of the typing tutor alone. Builds on any system:
;   makensis -DVERSION=2026.12.27.0127 -DPAGE=../dist/index.html -DOUT=setup.exe installer/tutor.nsi
; It installs the tutor exactly where and how the Klei Kodesh setup does (KleiKodeshProject,
; Build/installer-rs/src/install/tutor.rs, edge_app.rs, layout.rs): %LOCALAPPDATA%\KleiKodesh\TypingTutor, opened
; as an Edge app window, for the current user only, no administrator. Change them together.
;   /S           no window: installs, or updates keeping the shortcuts as they are
;   /DESKTOP=1|0 with or without a desktop shortcut      /LANG=he|en  language
; When the Klei Kodesh setup manages an install here (it saved its product list), the tutor joins that list, so
; Klei Kodesh updates it and its "Apps & features" entry removes it. Nothing else of Klei Kodesh is touched.
Unicode true
!ifndef VERSION | PAGE | OUT
  !error "VERSION, PAGE and OUT are needed"
!endif
!include MUI2.nsh
!include nsDialogs.nsh
!include LogicLib.nsh
!include WinVer.nsh
!include FileFunc.nsh
!include WordFunc.nsh
!include x64.nsh

!define ROOT "$LOCALAPPDATA\KleiKodesh"
!define DIR "${ROOT}\TypingTutor"
!define KK_STATE "Software\KleiKodesh"
!define ENTRY "Software\Microsoft\Windows\CurrentVersion\Uninstall\KleiKodeshTypingTutor"
!define EDGE_KEY "SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe"
; Shortcut and Start menu folder names, and every earlier spelling (tutor.rs SHORTCUT_NAMES, layout.rs).
!define NAME_HE "הקלדה עיוורת"
!define NAME_EN "Touch Typing"
!define NAME_OLD "מאמן הקלדה"
!define MENU_HE "כלי קודש"
!define MENU_EN "Klei Kodesh"

Name "$(AppName)"
OutFile "${OUT}"
InstallDir "${DIR}"
RequestExecutionLevel user
SetCompressor /SOLID lzma
ManifestDPIAware true
BrandingText "$(Publisher)"
VIProductVersion "${VERSION}"
VIAddVersionKey /LANG=0 "ProductName" "${NAME_HE}"
VIAddVersionKey /LANG=0 "FileDescription" "${NAME_HE} - ${NAME_EN}"
VIAddVersionKey /LANG=0 "CompanyName" "צוות כלי קודש"
VIAddVersionKey /LANG=0 "FileVersion" "${VERSION}"
VIAddVersionKey /LANG=0 "ProductVersion" "${VERSION}"
VIAddVersionKey /LANG=0 "LegalCopyright" ""

Var Edge
Var WantDesktop
Var DesktopBox
Var English
Var Managed      ; "1": the Klei Kodesh setup manages the install here
Var PageUrl

!define MUI_ICON "tutor.ico"
!define MUI_UNICON "tutor.ico"
!define MUI_ABORTWARNING
Page custom ChoosePage ChoosePageLeave
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_TITLE "$(DoneTitle)"
!define MUI_FINISHPAGE_TEXT "$(DoneText)"
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_TEXT "$(OpenTutor)"
!define MUI_FINISHPAGE_RUN_FUNCTION OpenTutor
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Hebrew"
!insertmacro MUI_LANGUAGE "English"

!macro Text name he en
  LangString ${name} ${LANG_HEBREW} "${he}"
  LangString ${name} ${LANG_ENGLISH} "${en}"
!macroend
!insertmacro Text AppName "${NAME_HE}" "${NAME_EN}"
!insertmacro Text Publisher "צוות כלי קודש" "Klei Kodesh team"
!insertmacro Text ChooseTitle "התקנת הקלדה עיוורת" "Install Touch Typing"
!insertmacro Text UpdateTitle "עדכון הקלדה עיוורת" "Update Touch Typing"
!insertmacro Text ChooseSub "לימוד הקלדה עיוורת בעברית" "Learn Hebrew touch typing"
!insertmacro Text About "לימוד הקלדה עיוורת בעברית. נפתח בחלון משלו ועובד גם בלי אינטרנט." "Learn Hebrew touch typing. Opens in its own window and works offline."
!insertmacro Text NoAdmin "ההתקנה למשתמש הנוכחי בלבד ואינה דורשת הרשאות מנהל." "Installs for the current user only. No administrator rights needed."
!insertmacro Text DesktopText "צור קיצור דרך בשולחן העבודה" "Create a desktop shortcut"
!insertmacro Text InstallText "התקן" "Install"
!insertmacro Text UpdateText "עדכן" "Update"
!insertmacro Text DoneTitle "הכל מוכן" "You're all set"
!insertmacro Text DoneText "הקלדה עיוורת מופיעה גם בתפריט ההתחלה." "Touch Typing is also in the Start menu."
!insertmacro Text OpenTutor "פתח את הקלדה עיוורת" "Open Touch Typing"
!insertmacro Text Description "הקלדה עיוורת בעברית" "Hebrew touch typing"
!insertmacro Text OldWindows "התוכנה דורשת Windows 10 ומעלה." "This software requires Windows 10 or later."
!insertmacro Text NoEdge "ההקלדה העיוורת דורשת את Microsoft Edge." "Touch Typing needs Microsoft Edge."
!insertmacro Text CopyFailed "העתקת הקבצים נכשלה." "Copying the files failed."
!insertmacro Text ShortcutFailed "יצירת קיצור הדרך נכשלה." "Creating the shortcut failed."

; ── Shared by the installer and the uninstaller ──

; Every shortcut of the tutor, in both languages. The Start menu folders go only when empty.
!macro RemoveShortcuts
  !insertmacro RemoveNamed "${NAME_HE}"
  !insertmacro RemoveNamed "${NAME_EN}"
  !insertmacro RemoveNamed "${NAME_OLD}"
  RMDir "$SMPROGRAMS\${MENU_HE}"
  RMDir "$SMPROGRAMS\${MENU_EN}"
!macroend
!macro RemoveNamed name
  Delete "$SMPROGRAMS\${MENU_HE}\${name}.lnk"
  Delete "$SMPROGRAMS\${MENU_EN}\${name}.lnk"
  Delete "$DESKTOP\${name}.lnk"
!macroend

; ── Install ──

Function .onInit
  SetShellVarContext current
  ; Language: /LANG, else the installed one, else Hebrew when Windows is in Hebrew.
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/LANG=" $1
  ${If} ${Errors}
    ReadRegStr $1 HKCU "Software\VB and VBA Program Settings\KleiKodesh\General" "UiLanguage"
    ${If} $1 == ""
      ReadRegStr $1 HKCU "${ENTRY}" "UiLanguage"
    ${EndIf}
  ${EndIf}
  ${If} $1 == ""
    System::Call 'kernel32::GetUserDefaultUILanguage() i .r2'
    IntOp $2 $2 & 0x3ff
    ${If} $2 == 13 ; LANG_HEBREW
      StrCpy $1 "he"
    ${EndIf}
  ${EndIf}
  ${If} $1 == "he"
    StrCpy $LANGUAGE ${LANG_HEBREW}
    StrCpy $English 0
  ${Else}
    StrCpy $LANGUAGE ${LANG_ENGLISH}
    StrCpy $English 1
  ${EndIf}

  ${IfNot} ${AtLeastWin10}
    MessageBox MB_OK|MB_ICONSTOP "$(OldWindows)" /SD IDOK
    SetErrorLevel 1
    Quit
  ${EndIf}
  Call FindEdge
  ${If} $Edge == ""
    MessageBox MB_OK|MB_ICONSTOP "$(NoEdge)" /SD IDOK
    SetErrorLevel 1
    Quit
  ${EndIf}

  ; An update keeps the user's choice; a new install starts without a desktop shortcut.
  StrCpy $WantDesktop 0
  ${If} ${FileExists} "$DESKTOP\${NAME_HE}.lnk"
  ${OrIf} ${FileExists} "$DESKTOP\${NAME_EN}.lnk"
  ${OrIf} ${FileExists} "$DESKTOP\${NAME_OLD}.lnk"
    StrCpy $WantDesktop 1
  ${EndIf}
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/DESKTOP=" $1
  ${IfNot} ${Errors}
    StrCpy $WantDesktop $1
  ${EndIf}

  ; The folder is fixed: Klei Kodesh finds the tutor by it.
  StrCpy $INSTDIR "${DIR}"
FunctionEnd

Function FindEdge
  StrCpy $Edge ""
  SetRegView 64
  ReadRegStr $Edge HKLM "${EDGE_KEY}" ""
  SetRegView 32
  ${If} $Edge == ""
    ReadRegStr $Edge HKLM "${EDGE_KEY}" ""
  ${EndIf}
  ${If} $Edge == ""
    ReadRegStr $Edge HKCU "${EDGE_KEY}" ""
  ${EndIf}
  ${IfNot} ${FileExists} "$Edge"
    StrCpy $Edge ""
  ${EndIf}
FunctionEnd

Function ChoosePage
  ${If} ${FileExists} "${DIR}\index.html"
    !insertmacro MUI_HEADER_TEXT "$(UpdateTitle)" "$(ChooseSub)"
  ${Else}
    !insertmacro MUI_HEADER_TEXT "$(ChooseTitle)" "$(ChooseSub)"
  ${EndIf}
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}
  ${If} $English == 0
    nsDialogs::SetRTL 1
  ${EndIf}
  ${NSD_CreateLabel} 0 8u 100% 20u "$(About)"
  Pop $0
  ${NSD_CreateLabel} 0 34u 100% 20u "$(NoAdmin)"
  Pop $0
  ${NSD_CreateCheckbox} 0 62u 100% 12u "$(DesktopText)"
  Pop $DesktopBox
  ${If} $WantDesktop == 1
    ${NSD_Check} $DesktopBox
  ${EndIf}
  GetDlgItem $0 $HWNDPARENT 1
  ${If} ${FileExists} "${DIR}\index.html"
    SendMessage $0 ${WM_SETTEXT} 0 "STR:$(UpdateText)"
  ${Else}
    SendMessage $0 ${WM_SETTEXT} 0 "STR:$(InstallText)"
  ${EndIf}
  nsDialogs::Show
FunctionEnd

Function ChoosePageLeave
  ${NSD_GetState} $DesktopBox $0
  ${If} $0 == ${BST_CHECKED}
    StrCpy $WantDesktop 1
  ${Else}
    StrCpy $WantDesktop 0
  ${EndIf}
FunctionEnd

; $PageUrl = the page's file URL. Every byte outside plain path characters is percent-encoded (UTF-8): a raw
; Hebrew or spaced user name made Edge open an empty window (edge_app.rs page_url).
Function MakePageUrl
  StrCpy $PageUrl "file:///"
  StrCpy $0 "${DIR}\index.html"
  System::Call 'kernel32::WideCharToMultiByte(i 65001, i 0, w r0, i -1, p 0, i 0, p 0, p 0) i .r1'
  System::Alloc $1
  Pop $2
  System::Call 'kernel32::WideCharToMultiByte(i 65001, i 0, w r0, i -1, p r2, i r1, p 0, p 0)'
  IntOp $1 $1 - 2 ; the last byte before the closing zero
  ${ForEach} $3 0 $1 + 1
    IntPtrOp $4 $2 + $3
    System::Call '*$4(&i1 .r5)'
    IntOp $5 $5 & 0xff
    ${If} $5 == 92 ; backslash
      StrCpy $PageUrl "$PageUrl/"
    ${ElseIf} $5 >= 48
    ${AndIf} $5 <= 58 ; 0-9 :
      IntFmt $6 "%c" $5
      StrCpy $PageUrl "$PageUrl$6"
    ${ElseIf} $5 >= 65
    ${AndIf} $5 <= 90
      IntFmt $6 "%c" $5
      StrCpy $PageUrl "$PageUrl$6"
    ${ElseIf} $5 >= 97
    ${AndIf} $5 <= 122
      IntFmt $6 "%c" $5
      StrCpy $PageUrl "$PageUrl$6"
    ${ElseIf} $5 == 45 ; -
    ${OrIf} $5 == 46   ; .
    ${OrIf} $5 == 95   ; _
    ${OrIf} $5 == 126  ; ~
      IntFmt $6 "%c" $5
      StrCpy $PageUrl "$PageUrl$6"
    ${Else}
      IntFmt $6 "%02X" $5
      StrCpy $PageUrl "$PageUrl%$6"
    ${EndIf}
  ${Next}
  System::Free $2
FunctionEnd

!macro Shortcut folder
  ClearErrors
  CreateShortcut "${folder}\$(AppName).lnk" "$Edge" '--app="$PageUrl"' "${DIR}\tutor.ico" 0 SW_SHOWNORMAL "" "$(Description)"
  ${If} ${Errors}
    MessageBox MB_OK|MB_ICONSTOP "$(ShortcutFailed)" /SD IDOK
    SetErrorLevel 1
    Abort "$(ShortcutFailed)"
  ${EndIf}
!macroend

Section
  SetShellVarContext current
  ClearErrors
  SetOutPath "${DIR}"
  SetOverwrite try
  File "/oname=index.html" "${PAGE}"
  File "tutor.ico"
  ${If} ${Errors}
    MessageBox MB_OK|MB_ICONSTOP "$(CopyFailed)" /SD IDOK
    SetErrorLevel 1
    Abort "$(CopyFailed)"
  ${EndIf}

  Call MakePageUrl
  !insertmacro RemoveShortcuts
  ${If} $English == 1
    StrCpy $7 "$SMPROGRAMS\${MENU_EN}"
  ${Else}
    StrCpy $7 "$SMPROGRAMS\${MENU_HE}"
  ${EndIf}
  CreateDirectory "$7"
  !insertmacro Shortcut "$7"
  ${If} $WantDesktop == 1
    !insertmacro Shortcut "$DESKTOP"
  ${EndIf}

  ; Who updates and removes it later.
  StrCpy $Managed 0
  ClearErrors
  ReadRegStr $0 HKCU "${KK_STATE}" "Products"
  ${IfNot} ${Errors}
    StrCpy $Managed 1
    ${WordFind} ",$0," ",tutor," "E+1{" $1
    ${If} ${Errors}
      ${If} $0 == ""
        WriteRegStr HKCU "${KK_STATE}" "Products" "tutor"
      ${Else}
        WriteRegStr HKCU "${KK_STATE}" "Products" "$0,tutor"
      ${EndIf}
    ${EndIf}
  ${EndIf}
  ${If} $Managed == 1
    DeleteRegKey HKCU "${ENTRY}"
    Delete "${DIR}\uninstall.exe"
  ${Else}
    WriteUninstaller "${DIR}\uninstall.exe"
    WriteRegStr HKCU "${ENTRY}" "DisplayName" "$(AppName)"
    WriteRegStr HKCU "${ENTRY}" "DisplayVersion" "${VERSION}"
    WriteRegStr HKCU "${ENTRY}" "Publisher" "$(Publisher)"
    WriteRegStr HKCU "${ENTRY}" "DisplayIcon" "${DIR}\tutor.ico"
    WriteRegStr HKCU "${ENTRY}" "InstallLocation" "${DIR}"
    WriteRegStr HKCU "${ENTRY}" "UninstallString" '"${DIR}\uninstall.exe"'
    WriteRegStr HKCU "${ENTRY}" "QuietUninstallString" '"${DIR}\uninstall.exe" /S'
    WriteRegDWORD HKCU "${ENTRY}" "NoModify" 1
    WriteRegDWORD HKCU "${ENTRY}" "NoRepair" 1
    ${GetSize} "${DIR}" "/S=0K" $0 $1 $2
    WriteRegDWORD HKCU "${ENTRY}" "EstimatedSize" $0
    ${If} $English == 1
      WriteRegStr HKCU "${ENTRY}" "UiLanguage" "en"
    ${Else}
      WriteRegStr HKCU "${ENTRY}" "UiLanguage" "he"
    ${EndIf}
  ${EndIf}
SectionEnd

Function OpenTutor
  Exec '"$Edge" --app="$PageUrl"'
FunctionEnd

; ── Uninstall ──

Function un.onInit
  SetShellVarContext current
  ReadRegStr $0 HKCU "${ENTRY}" "UiLanguage"
  ${If} $0 == "en"
    StrCpy $LANGUAGE ${LANG_ENGLISH}
  ${Else}
    StrCpy $LANGUAGE ${LANG_HEBREW}
  ${EndIf}
FunctionEnd

Section Uninstall
  SetShellVarContext current
  !insertmacro RemoveShortcuts
  ; Only what this installer wrote; the Klei Kodesh folder goes only when nothing else is in it.
  Delete "${DIR}\index.html"
  Delete "${DIR}\tutor.ico"
  Delete "${DIR}\uninstall.exe"
  SetOutPath "$TEMP"
  RMDir "${DIR}"
  RMDir "${ROOT}"
  DeleteRegKey HKCU "${ENTRY}"
  ; Klei Kodesh was installed after it and lists it too.
  ClearErrors
  ReadRegStr $0 HKCU "${KK_STATE}" "Products"
  ${IfNot} ${Errors}
    ${un.WordReplace} ",$0," ",tutor," "," "+" $1
    ${If} $1 == ","
      WriteRegStr HKCU "${KK_STATE}" "Products" ""
    ${Else}
      StrCpy $1 $1 -1 1
      WriteRegStr HKCU "${KK_STATE}" "Products" "$1"
    ${EndIf}
  ${EndIf}
SectionEnd
