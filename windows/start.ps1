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

# What is really new? A file that is already the same is never written again: nothing to gain, and the antivirus may be watching it.
$old = Join-Path $To '.old'; $files = @(); $fresh = @(); $extra = @(); $has = -not $same -and -not (Get-Missing $To); $now = ''
# GetFiles keeps the folder as it was given. Get-ChildItem would answer with the long name of a folder given as RUNNER~1, and the cut would be wrong.
function Get-Names($d) { foreach ($p in $parts) { $q = Join-Path $d $p; if (Test-Path -LiteralPath $q -PathType Leaf) { $p } elseif (Test-Path -LiteralPath $q) { foreach ($f in [IO.Directory]::GetFiles($q, '*', 'AllDirectories')) { Join-Path $p $f.Substring($q.Length + 1) } } } }
function Test-Same($n) { $t = Join-Path $To $n; (Test-Path -LiteralPath $t) -and (Get-FileHash -LiteralPath $t).Hash -eq (Get-FileHash -LiteralPath (Join-Path $from $n)).Hash }
function Stop-Here($n) { Write-Both "Το αρχείο $n δεν μπόρεσε να μπει στη θέση του, και σταμάτησα." "The file $n could not be put in place, so this stopped." }
if (-not $same) {
  try {
    $files = @(Get-Names $from); foreach ($now in $files) { if (-not (Test-Same $now)) { $fresh += $now } }
    if ($has) { $extra = @(Get-Names $To | Where-Object { $files -notcontains $_ }) }
    # Asked before anything is stopped or moved, so that a refusal costs nothing and the program keeps running.
    foreach ($now in $fresh) { $t = Join-Path $To $now; if (Test-Path -LiteralPath $t) { [IO.File]::Open($t, 'Open', 'ReadWrite', 'ReadWrite').Dispose() } }
  } catch { Stop-Here $now; if ($has) { Write-Both 'Η προηγούμενη έκδοση έμεινε όπως ήταν.' 'The version you had is still there, as it was.' }; Write-Guard; exit 1 }
}
$change = $fresh.Count + $extra.Count -gt 0
if ($has -and -not $change) { $v = (Get-Content -LiteralPath (Join-Path $To 'package.json') -Raw -Encoding UTF8 | ConvertFrom-Json).version; Write-Both "Έχεις ήδη την έκδοση $v, ολόκληρη. Δεν χρειάζεται να αλλάξει τίποτα." "You already have version $v, complete. Nothing needs to change." }

# An older copy that is running has to stop first, only that one. Try clean HTTP quit first before touching process lists.
$ran = $null; $port = if ($env:PORT) { $env:PORT } else { '8795' }
$oldProcs = if ($change) { @(Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains((Join-Path $To 'src\server.mjs')) }) } else { @() }
if ($oldProcs.Count -gt 0) {
  $ran = $oldProcs[0].ExecutablePath
  try { Invoke-RestMethod "http://127.0.0.1:$port/api/do" -Method Post -Headers @{ 'X-Home' = '1'; 'Content-Type' = 'application/json' } -Body '{"act":"quit"}' -TimeoutSec 2 | Out-Null } catch {}
  foreach ($proc in $oldProcs) {
    Wait-Process -Id $proc.ProcessId -Timeout 4 -ErrorAction SilentlyContinue
    if (-not (Get-Process -Id $proc.ProcessId -ErrorAction SilentlyContinue)) { continue }
    Stop-Process -Id $proc.ProcessId -ErrorAction SilentlyContinue
    Wait-Process -Id $proc.ProcessId -Timeout 6 -ErrorAction SilentlyContinue
  }
}

# All of it or nothing: a copy of the one that works waits in .old until every new file is in place and the same as the one it came from.
# start.mjs throws .old away once the new version has answered, or brings it back.
if ($change) {
  $done = @()
  try {
    New-Item -ItemType Directory -Force -Path $To | Out-Null
    if (Test-Path -LiteralPath $old) { Remove-Item -LiteralPath $old -Recurse -Force }
    if ($has) { New-Item -ItemType Directory -Path $old | Out-Null; foreach ($p in $parts) { $now = $p; $q = Join-Path $To $p; if (Test-Path -LiteralPath $q) { Copy-Item -LiteralPath $q -Destination (Join-Path $old $p) -Recurse -Force } } }
    foreach ($now in $fresh) { $t = Join-Path $To $now; [void][IO.Directory]::CreateDirectory((Split-Path -Parent $t)); $done += $now; [IO.File]::Copy((Join-Path $from $now), $t, $true) }
    foreach ($now in $extra) { $done += $now; Remove-Item -LiteralPath (Join-Path $To $now) -Force }
    foreach ($now in $files) { if (-not (Test-Same $now)) { throw 'not the same' } }
  } catch {
    Stop-Here $now
    if ($has) {
      try {
        foreach ($n in $done) { $t = Join-Path $To $n; $w = Join-Path $old $n; if (Test-Path -LiteralPath $w) { if (-not (Test-Path -LiteralPath $t) -or (Get-FileHash -LiteralPath $t).Hash -ne (Get-FileHash -LiteralPath $w).Hash) { [IO.File]::Copy($w, $t, $true) } } elseif (Test-Path -LiteralPath $t) { Remove-Item -LiteralPath $t -Force } }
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

# The icon. Pure Node.js [MS-SHLLINK] writer handles Greek folder names directly with zero C# compilation (csc.exe) or COM.
$title, $also = if ($el) { 'Διακόπτης', 'Homeswitch' } else { 'Homeswitch', 'Διακόπτης' }
$noIcon = $false
function New-Icon($folder, $more) {
  if (Test-Path -LiteralPath $folder) {
    $startJs = Join-Path $To 'start.mjs'
    $sArgs = @((Join-Path $To 'src\shortcut.mjs'), '--file', (Join-Path $folder "$title.lnk"), '--target', $node, '--script', $startJs, '--dir', $To, '--icon', (Join-Path $To 'icon.ico'), '--show', '7', '--twin', (Join-Path $folder "$also.lnk"), '--match', $startJs)
    if ($more.Trim()) { $sArgs += @('--extra', $more.Trim()) }
    $was = $ErrorActionPreference; $ErrorActionPreference = 'Continue'; & $node @sArgs 2>$null; $ErrorActionPreference = $was
    if ($LASTEXITCODE) { $script:noIcon = $true }
  }
}
if ($Icons) { New-Icon $Icons '' } else { New-Icon ([Environment]::GetFolderPath('Desktop')) ''; New-Icon ([Environment]::GetFolderPath('Programs')) ''; if ($WithWindows) { New-Icon ([Environment]::GetFolderPath('Startup')) ' --quiet' } }
if (-not $NoStart) {
  & $node (Join-Path $To 'start.mjs')
  if ($LASTEXITCODE -eq 2) { Write-Both 'Η νέα έκδοση δεν ξεκίνησε, και γύρισε η προηγούμενη. Δουλεύει όπως πριν.' 'The new version did not start, so the one before it is back. It works as before.'; exit 1 }
  if ($LASTEXITCODE) { Write-Both 'Τα αρχεία μπήκαν, αλλά το πρόγραμμα δεν ξεκίνησε. Η σελίδα που άνοιξε λέει γιατί.' 'The files are in place, but the program did not start. The page that opened says why.'; exit 1 }
}
if ($noIcon) {
  Write-Both 'Το πρόγραμμα είναι έτοιμο και δουλεύει. Μόνο το εικονίδιο δεν μπήκε, γιατί το κρατάει το antivirus.' 'The program is ready and works. Only the icon is missing, because the antivirus holds it.'
  Write-Both 'Κάνε επανεκκίνηση στα Windows όταν μπορείς και άνοιξε ξανά το Start. Ως τότε θα το βρίσκεις στον browser:' 'Restart Windows when you can and open Start again. Until then you find it in the browser:'
  Write-Host "  http://127.0.0.1:$port/"; exit 3
}
Write-Both 'Έτοιμο. Το εικονίδιο είναι στην επιφάνεια εργασίας.' 'Done. The icon is on your desktop.'
exit 0
