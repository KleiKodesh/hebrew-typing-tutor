; Needs the variable $PageUrl and the define DIR.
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
