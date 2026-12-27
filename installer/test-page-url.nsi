; Writes the page address for a user name in Hebrew with a space to url.txt beside it (test-setup.ps1 checks it).
Unicode true
!include LogicLib.nsh
!define DIR "C:\Users\משה כהן\a#b%c"
Name "test"
OutFile "${OUT}"
RequestExecutionLevel user
SilentInstall silent
Var PageUrl
!include page-url.nsh
Section
  Call MakePageUrl
  FileOpen $0 "$EXEDIR\url.txt" w
  FileWrite $0 $PageUrl
  FileClose $0
SectionEnd
