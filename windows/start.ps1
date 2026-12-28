# Puts the program in its own folder of this Windows user, makes the icon and starts it. No administrator rights needed.
#   -WithWindows   start quietly every time this user signs in
param([string]$To, [string]$Icons, [switch]$WithWindows, [switch]$NoStart, [switch]$Yes, [switch]$NoOwnNode, [string]$NodeFrom)
$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'; [Console]::OutputEncoding = [Text.Encoding]::UTF8
$el = (Get-UICulture).Name -like 'el*'
function Write-Both($g, $e) { if ($el) { Write-Host $g } else { Write-Host $e } }
$from = Split-Path -Parent $PSScriptRoot; if (-not $To) { $To = Join-Path $env:LOCALAPPDATA 'Programs\Diakoptis' }

# An older copy that is running has to stop first, only that one.
Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains((Join-Path $To 'src\server.mjs')) } | ForEach-Object { Stop-Process -Id $_.ProcessId }
if ($from.TrimEnd('\') -ne $To.TrimEnd('\')) {
  New-Item -ItemType Directory -Force -Path $To | Out-Null
  foreach ($p in 'src', 'web', 'windows', 'start.mjs', 'package.json', 'icon.ico', 'NOTICE.md', 'Start.cmd') { Copy-Item -LiteralPath (Join-Path $from $p) -Destination $To -Recurse -Force }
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
    if (-not $Yes) { $a = Read-Host $(if ($el) { 'Να το κατεβάσω; (Ν/Ο)' } else { 'Download it? (Y/N)' }); if ($a -notmatch '^\s*(ν|n|y|ναι|nai|yes)\s*$') { Write-Both 'Εντάξει, σταμάτησα.' 'All right, stopped.'; exit 1 } }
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
$title = if ($el) { 'Διακόπτης' } else { 'Homeswitch' }
function New-Icon($folder, $more) {
  if (Test-Path -LiteralPath $folder) { [Icon0]::Make((Join-Path $folder "$title.lnk"), $node, '"' + (Join-Path $To 'start.mjs') + '"' + $more, $To, (Join-Path $To 'icon.ico')) }
}
if ($Icons) { New-Icon $Icons '' } else { New-Icon ([Environment]::GetFolderPath('Desktop')) ''; New-Icon ([Environment]::GetFolderPath('Programs')) ''; if ($WithWindows) { New-Icon ([Environment]::GetFolderPath('Startup')) ' --quiet' } }
if (-not $NoStart) { & $node (Join-Path $To 'start.mjs') }
Write-Both 'Έτοιμο. Το εικονίδιο είναι στην επιφάνεια εργασίας.' 'Done. The icon is on your desktop.'
exit 0
