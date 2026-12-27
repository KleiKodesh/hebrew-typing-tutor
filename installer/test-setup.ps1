# Installs, updates and removes the tutor for real on a GitHub runner (setup-exe.yml): alone, and beside a
# (made up) Klei Kodesh install that must stay as it is. Writes to the user's own profile: never run it on your PC.
param([Parameter(Mandatory)][string]$Setup, [Parameter(Mandatory)][string]$PageUrlTest, [string]$Shots)
$ErrorActionPreference = 'Stop'
if (-not $env:GITHUB_ACTIONS) { throw 'only on a GitHub runner' }
$script:failed = $false
$root = "$env:LOCALAPPDATA\KleiKodesh"; $dir = "$root\TypingTutor"
$menu = "$env:APPDATA\Microsoft\Windows\Start Menu\Programs"
$desktop = [Environment]::GetFolderPath('Desktop')
$state = 'HKCU:\Software\KleiKodesh'
$entry = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\KleiKodeshTypingTutor'
function Check([bool]$ok, [string]$what) { if ($ok) { "ok   $what" } else { "FAIL $what"; $script:failed = $true } }
function Run([string]$exe, [string[]]$more) { (Start-Process $exe -ArgumentList (@('/S') + $more) -Wait -PassThru).ExitCode }
function Products { (Get-ItemProperty $state).Products }
# The uninstaller goes on as a copy of itself in the temp folder: wait for its result.
function Uninstall {
    Start-Process "$dir\uninstall.exe" -ArgumentList '/S' -Wait
    for ($i = 0; $i -lt 60 -and ((Test-Path $dir) -or (Test-Path $entry)); $i++) { Start-Sleep -Milliseconds 250 }
    Start-Sleep 1
}
$page = [IO.Path]::GetFullPath("$dir\index.html")
$he = "$menu\כלי קודש\הקלדה עיוורת.lnk"; $en = "$menu\Klei Kodesh\Touch Typing.lnk"
$shell = New-Object -ComObject WScript.Shell

# A Hebrew or spaced user name in the page's address.
Start-Process $PageUrlTest -Wait
$url = Get-Content (Join-Path (Split-Path $PageUrlTest) 'url.txt') -Raw
Check ($url -eq 'file:///C:/Users/%D7%9E%D7%A9%D7%94%20%D7%9B%D7%94%D7%9F/a%23b%25c/index.html') "Hebrew user name: $url"

Check ((Run $Setup '/LANG=en') -eq 0) 'clean PC: exit 0'
Check ((Get-Item $page).Length -gt 100KB) 'the page is installed'
Check (Test-Path -LiteralPath $en) 'English Start menu shortcut'
$link = $shell.CreateShortcut($en)
"     $($link.TargetPath) $($link.Arguments)"
Check ($link.TargetPath -match 'msedge\.exe$' -and (Test-Path $link.TargetPath)) 'it opens Edge'
Check ($link.Arguments -eq "--app=`"file:///$($page.Replace('\','/'))`"") 'it opens the page as an app'
Check (-not (Test-Path "$desktop\Touch Typing.lnk")) 'no desktop shortcut unless asked for'
Check ((Get-ItemProperty $entry).DisplayName -eq 'Touch Typing') 'listed in Apps & features'

Check ((Run $Setup '/LANG=he', '/DESKTOP=1') -eq 0) 'Hebrew, with a desktop shortcut: exit 0'
Check ((Test-Path -LiteralPath $he) -and -not (Test-Path "$menu\Klei Kodesh")) 'the shortcut follows the language'
Check (Test-Path -LiteralPath "$desktop\הקלדה עיוורת.lnk") 'desktop shortcut'
Set-Content $page 'old tutor'
Check ((Run $Setup) -eq 0) 'update: exit 0'
Check ((Get-Item $page).Length -gt 100KB) 'the page is updated'
Check ((Test-Path -LiteralPath $he) -and (Test-Path -LiteralPath "$desktop\הקלדה עיוורת.lnk")) 'language and desktop shortcut kept'
Uninstall
Check (-not (Test-Path $root)) 'uninstall: files removed'
Check (-not (Test-Path "$menu\כלי קודש") -and -not (Test-Path -LiteralPath "$desktop\הקלדה עיוורת.lnk")) 'uninstall: shortcuts removed'
Check (-not (Test-Path $entry)) 'uninstall: gone from Apps & features'

# Beside Klei Kodesh.
New-Item -ItemType Directory $root, "$menu\כלי קודש" -Force | Out-Null
Set-Content "$root\KleiKodesh.vsto" 'theirs'
Set-Content -LiteralPath "$menu\כלי קודש\כתבי הקודש.lnk" 'theirs'
New-Item $state -Force | Out-Null
Set-ItemProperty $state Products 'addin,kitvei'; Set-ItemProperty $state Version '9.8.7'
foreach ($n in 1, 2) {
    Check ((Run $Setup '/LANG=he') -eq 0) "beside Klei Kodesh ($n): exit 0"
    Check ((Products) -eq 'addin,kitvei,tutor') "($n) the tutor is once in its list: $(Products)"
}
Check ((Get-ItemProperty $state).Version -eq '9.8.7') 'its version is kept'
Check (-not (Test-Path $entry) -and -not (Test-Path "$dir\uninstall.exe")) 'Klei Kodesh removes it: no second entry'
Check ((Get-Content "$root\KleiKodesh.vsto") -eq 'theirs' -and (Test-Path -LiteralPath "$menu\כלי קודש\כתבי הקודש.lnk")) 'its files and shortcuts are kept'

# The tutor first, Klei Kodesh later, then the tutor's own uninstall.
Remove-Item $state -Recurse; Remove-Item $dir -Recurse
Check ((Run $Setup '/LANG=he') -eq 0) 'tutor first: exit 0'
New-Item $state -Force | Out-Null
Set-ItemProperty $state Products 'addin,tutor,calendar'
Uninstall
Check ((Products) -eq 'addin,calendar') "uninstall takes only the tutor off the list: $(Products)"
Check ((Test-Path "$root\KleiKodesh.vsto") -and (Test-Path -LiteralPath "$menu\כלי קודש\כתבי הקודש.lnk") -and -not (Test-Path $dir)) 'and only its files'
Remove-Item $state, $root, "$menu\כלי קודש" -Recurse

if ($Shots) {
    New-Item -ItemType Directory $Shots -Force | Out-Null
    Add-Type -AssemblyName System.Drawing, System.Windows.Forms
    function Shot([string]$name) {
        $b = [Windows.Forms.Screen]::PrimaryScreen.Bounds
        $bmp = New-Object Drawing.Bitmap $b.Width, $b.Height
        [Drawing.Graphics]::FromImage($bmp).CopyFromScreen(0, 0, 0, 0, $bmp.Size)
        $bmp.Save("$Shots\$name.png")
    }
    foreach ($lang in 'he', 'en') {
        $p = Start-Process $Setup -ArgumentList "/LANG=$lang" -PassThru
        Start-Sleep 4; Shot "$lang-1-choose"
        [void]$shell.AppActivate($p.Id); $shell.SendKeys('{ENTER}'); Start-Sleep 4; Shot "$lang-2-done"
        # Next, then Finish, which opens the tutor.
        $shell.SendKeys('{ENTER}'); Start-Sleep 12; Shot "$lang-3-tutor"
        Check $p.HasExited "$($lang): the window finishes"
        Check (@(Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | Where-Object CommandLine -match 'TypingTutor/index\.html').Count -gt 0) "$($lang): it opens the tutor"
        Get-Process msedge -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
        if (-not $p.HasExited) { $p.Kill() }
    }
    Uninstall
}
if ($script:failed) { exit 1 }
