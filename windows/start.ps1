# Puts the program in its own folder of this Windows user, makes the icon and starts it. No administrator rights needed.
#   -WithWindows   start quietly every time this user signs in
param([string]$To, [string]$Icons, [switch]$WithWindows, [switch]$NoStart, [switch]$Yes, [switch]$NoOwnNode, [string]$NodeFrom, [ValidateSet('', 'el', 'en')][string]$Lang = '')
$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'; [Console]::OutputEncoding = [Text.Encoding]::UTF8; try { [Console]::InputEncoding = [Text.Encoding]::UTF8 } catch {}
$place = (Get-ItemProperty 'HKCU:\Control Panel\International\Geo' -ErrorAction SilentlyContinue).Name
$el = if ($Lang -eq 'el') { $true } elseif ($Lang -eq 'en') { $false } else { ((Get-UICulture).Name -like 'el*') -or ($place -in 'GR', 'CY') }
function Test-Consent([string]$Answer, [bool]$Greek) {
  if ($null -eq $Answer) { return $false }
  $clean = $Answer.Trim().ToLowerInvariant()
  if ($Greek) { return $clean -in @('ν', 'ναι', 'nai', 'y', 'yes') }
  return $clean -in @('y', 'yes')
}
function Write-Both($g, $e) { if ($el) { Write-Host $g } else { Write-Host $e } }
$from = Split-Path -Parent $PSScriptRoot; if (-not $To) { $To = Join-Path $env:LOCALAPPDATA 'Programs\Diakoptis' }

$parts = 'src', 'web', 'windows', 'start.mjs', 'package.json', 'icon.ico', 'NOTICE.md', 'Start.cmd'
function Get-Missing($d) { 'src\server.mjs', 'web\index.html', 'start.mjs', 'package.json' | Where-Object { -not (Test-Path -LiteralPath (Join-Path $d $_)) } | Select-Object -First 1 }
function Write-Guard {
  Write-Both 'Συνήθως το σταματάει το antivirus. Κάνε επανεκκίνηση στον υπολογιστή και άνοιξε ξανά το Start.' 'Usually the antivirus stops it. Restart the computer and open Start again.'
  Write-Both "Αν ξαναγίνει, δες τις ειδοποιήσεις και την καραντίνα του antivirus και επίτρεψε μόνο αυτόν τον φάκελο:" 'If it happens again, look at the notifications and the quarantine of the antivirus and allow only this folder:'
  Write-Host "  $To"
  Write-Both 'Μην κλείσεις το antivirus. Οι ρυθμίσεις και οι κωδικοί σου είναι αλλού και δεν πειράχτηκαν.' 'Do not turn the antivirus off. Your settings and passwords are kept elsewhere and were not touched.'
}
$same = $from.TrimEnd('\') -eq $To.TrimEnd('\')
$gone = Get-Missing $from
if ($gone) { Write-Both "Λείπει το αρχείο $gone από τον φάκελο που κατέβασες. Αποσυμπίεσε ξανά όλο το αρχείο. Δεν άλλαξα τίποτα." "The file $gone is missing from the downloaded folder. Please unzip the whole file again. Nothing was changed."; Write-Guard; exit 1 }

# An older copy that is running has to stop first, only that one.
$ran = $null
Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains((Join-Path $To 'src\server.mjs')) } | ForEach-Object { $ran = $_.ExecutablePath; Stop-Process -Id $_.ProcessId; Wait-Process -Id $_.ProcessId -Timeout 10 -ErrorAction SilentlyContinue }

# All of it or nothing: the copy that works waits in .old until every new file is in place and the same as the one it came from.
# start.mjs throws .old away once the new version has answered, or brings it back.
if (-not $same) {
  $old = Join-Path $To '.old'; $moved = @(); $now = ''; $keeps = $false
  try {
    New-Item -ItemType Directory -Force -Path $To | Out-Null
    if (-not (Get-Missing $To)) {
      $keeps = $true
      if (Test-Path -LiteralPath $old) { Remove-Item -LiteralPath $old -Recurse -Force }
      New-Item -ItemType Directory -Path $old | Out-Null
      foreach ($p in $parts) { $now = $p; if (Test-Path -LiteralPath (Join-Path $To $p)) { Move-Item -LiteralPath (Join-Path $To $p) -Destination (Join-Path $old $p); $moved += $p } }
    }
    $files = foreach ($p in $parts) { Get-ChildItem -LiteralPath (Join-Path $from $p) -Recurse -File -Force | ForEach-Object { $_.FullName.Substring($from.TrimEnd('\').Length + 1) } }
    foreach ($now in $files) { $t = Join-Path $To $now; [void][IO.Directory]::CreateDirectory((Split-Path -Parent $t)); [IO.File]::Copy((Join-Path $from $now), $t, $true) }
    foreach ($now in $files) { if ((Get-FileHash -LiteralPath (Join-Path $To $now)).Hash -ne (Get-FileHash -LiteralPath (Join-Path $from $now)).Hash) { throw 'not the same' } }
  } catch {
    Write-Both "Το αρχείο $now δεν μπόρεσε να μπει στη θέση του, και σταμάτησα." "The file $now could not be put in place, so this stopped."
    if ($keeps) {
      try {
        foreach ($p in $moved) { $t = Join-Path $To $p; if (Test-Path -LiteralPath $t) { Remove-Item -LiteralPath $t -Recurse -Force }; Move-Item -LiteralPath (Join-Path $old $p) -Destination $t }
        Remove-Item -LiteralPath $old -Recurse -Force
        Write-Both 'Η προηγούμενη έκδοση έμεινε όπως ήταν.' 'The version you had is still there, as it was.'
        if ($ran -and -not $NoStart) { & $ran (Join-Path $To 'start.mjs') --quiet }
      } catch { Write-Both "Η προηγούμενη έκδοση είναι στον φάκελο $old" "The version you had is in $old" }
    }
    Write-Guard; exit 1
  }
}

# Node.js runs the program: the one next to it, then one already on the computer, and only then a download, after asking.
function Test-Node($f) { try { [int]((& $f --version) -replace '^v(\d+)\..*', '$1') -ge 22 } catch { $false } }
$node = Join-Path $To 'runtime\node.exe'
if (-not ((Test-Path -LiteralPath $node) -and (Test-Node $node))) {
  $own = if ($NoOwnNode) { $null } else { Get-Command node.exe -ErrorAction SilentlyContinue | Select-Object -First 1 }
  if ($own -and (Test-Node $own.Source)) { $node = $own.Source }
  else {
    $arm = ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') -or ($env:PROCESSOR_ARCHITEW6432 -eq 'ARM64'); $kind = if ($arm) { 'arm64' } else { 'x64' }; $name = "node-v26.15.0-win-$kind"
    # Fingerprints as published in https://nodejs.org/dist/v26.15.0/SHASUMS256.txt
    $want = @{ x64 = '879421a4c4fc4c77a55c8e12ac1e1dadb3c4d4a52292d89d86a853468ba97f53'; arm64 = 'bc314197252db356d936f0e3d9c5e6f7fe3440769d1e34360994dae99cbdf32b' }[$kind]
    Write-Both 'Χρειάζεται το Node.js (δωρεάν, περίπου 40 MB). Θα κατέβει από το nodejs.org, μόνο για αυτό το πρόγραμμα.' 'Node.js is needed (free, about 40 MB). It comes from nodejs.org, for this program only.'
    if (-not $Yes) { $a = Read-Host $(if ($el) { 'Να το κατεβάσω; (Ν/Ο)' } else { 'Download it? (Y/N)' }); if (-not (Test-Consent $a $el)) { Write-Both 'Εντάξει, σταμάτησα.' 'All right, stopped.'; exit 1 } }
    $tmp = Join-Path $To 'runtime\node.zip'; New-Item -ItemType Directory -Force -Path (Split-Path $tmp) | Out-Null
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    $url = if ($NodeFrom) { $NodeFrom } else { "https://nodejs.org/dist/v26.15.0/$name.zip" }
    Write-Both 'Κατεβαίνει…' 'Downloading…'; (New-Object Net.WebClient).DownloadFile($url, $tmp)
    if ((Get-FileHash -LiteralPath $tmp -Algorithm SHA256).Hash -ne $want) { Remove-Item -LiteralPath $tmp -Force; Write-Both 'Το αρχείο που κατέβηκε δεν είναι το σωστό. Σταμάτησα, δεν το άνοιξα. Δοκίμασε ξανά.' 'The downloaded file is not the right one. Stopped without opening it. Please try again.'; exit 1 }
    Add-Type -AssemblyName System.IO.Compression.FileSystem; $z = [IO.Compression.ZipFile]::OpenRead($tmp)
    try { $e = $z.Entries | Where-Object { $_.FullName -eq "$name/node.exe" }; [IO.Compression.ZipFileExtensions]::ExtractToFile($e, $node, $true) } finally { $z.Dispose() }
    Remove-Item -LiteralPath $tmp -Force
  }
}

# The icon. Windows' older way of making shortcuts turns Greek folder names into question marks, so this asks the shell directly.
Add-Type @'
using System; using System.Text; using System.Runtime.InteropServices; using System.Runtime.InteropServices.ComTypes;
[ComImport, Guid("00021401-0000-0000-C000-000000000046")] class LinkObject {}
[ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("000214F9-0000-0000-C000-000000000046")]
interface ILink { void GetPath(StringBuilder f, int n, IntPtr d, uint k); void GetIDList(out IntPtr p); void SetIDList(IntPtr p); void GetDescription(StringBuilder s, int n); void SetDescription([MarshalAs(UnmanagedType.LPWStr)] string s); void GetWorkingDirectory(StringBuilder s, int n); void SetWorkingDirectory([MarshalAs(UnmanagedType.LPWStr)] string s); void GetArguments(StringBuilder s, int n); void SetArguments([MarshalAs(UnmanagedType.LPWStr)] string s); void GetHotkey(out short k); void SetHotkey(short k); void GetShowCmd(out int c); void SetShowCmd(int c); void GetIconLocation(StringBuilder s, int n, out int i); void SetIconLocation([MarshalAs(UnmanagedType.LPWStr)] string s, int i); void SetRelativePath([MarshalAs(UnmanagedType.LPWStr)] string s, uint r); void Resolve(IntPtr h, uint f); void SetPath([MarshalAs(UnmanagedType.LPWStr)] string s); }
public static class Icon0 { public static void Make(string file, string target, string args, string dir, string icon) { ILink l = (ILink)new LinkObject(); l.SetPath(target); l.SetArguments(args); l.SetWorkingDirectory(dir); l.SetIconLocation(icon, 0); l.SetShowCmd(7); ((IPersistFile)l).Save(file, true); } }
'@
$title, $also = if ($el) { 'Διακόπτης', 'Homeswitch' } else { 'Homeswitch', 'Διακόπτης' }
# The text inside an icon may begin at an odd place, so both are read.
function Test-Twin($f) { if (-not (Test-Path -LiteralPath $f)) { return $false }; $b = [IO.File]::ReadAllBytes($f); $s = Join-Path $To 'start.mjs'; [Text.Encoding]::Unicode.GetString($b).Contains($s) -or [Text.Encoding]::Unicode.GetString($b, 1, $b.Length - 1).Contains($s) }
function New-Icon($folder, $more) {
  if (Test-Path -LiteralPath $folder) { [Icon0]::Make((Join-Path $folder "$title.lnk"), $node, '"' + (Join-Path $To 'start.mjs') + '"' + $more, $To, (Join-Path $To 'icon.ico'))
    # One icon, not two: the other name goes, only if it is this same program.
    $twin = Join-Path $folder "$also.lnk"
    if (Test-Twin $twin) { Remove-Item -LiteralPath $twin -Force }
  }
}
if ($Icons) { New-Icon $Icons '' } else { New-Icon ([Environment]::GetFolderPath('Desktop')) ''; New-Icon ([Environment]::GetFolderPath('Programs')) ''; if ($WithWindows) { New-Icon ([Environment]::GetFolderPath('Startup')) ' --quiet' } }
if (-not $NoStart) {
  & $node (Join-Path $To 'start.mjs')
  if ($LASTEXITCODE -eq 2) { Write-Both 'Η νέα έκδοση δεν ξεκίνησε, και γύρισε η προηγούμενη. Δουλεύει όπως πριν.' 'The new version did not start, so the one before it is back. It works as before.'; exit 1 }
  if ($LASTEXITCODE) { Write-Both 'Τα αρχεία μπήκαν, αλλά το πρόγραμμα δεν ξεκίνησε. Η σελίδα που άνοιξε λέει γιατί.' 'The files are in place, but the program did not start. The page that opened says why.'; exit 1 }
}
Write-Both 'Έτοιμο. Το εικονίδιο είναι στην επιφάνεια εργασίας.' 'Done. The icon is on your desktop.'
exit 0
