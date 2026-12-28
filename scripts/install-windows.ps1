<#
.SYNOPSIS
Builds Hecaton from the latest main on GitHub and installs it for you on this PC.

.DESCRIPTION
  scripts\install-windows.ps1            build the latest main and install it
  scripts\install-windows.ps1 -Force     build and install even if that commit is already installed
  scripts\install-windows.ps1 -NoOpen    do not open Hecaton again afterwards

It does on Windows what scripts/install-mac.sh does on a Mac (#462).

The build happens in a copy of the repo that belongs to this script (in
%LOCALAPPDATA%\hecaton-build), so it never touches a checkout that you or an
agent is working in.

The installer it builds installs Hecaton for the current user only, in
%LOCALAPPDATA%\Programs\hecaton, so no admin rights are needed. If Hecaton is
open, it is closed for the install and opened again afterwards (unless
-NoOpen is given). Its sessions keep running in the meantime.

Where scripts are not allowed to run, run it as:
  powershell -ExecutionPolicy Bypass -File scripts\install-windows.ps1

To try the script with a build copy of its own, set:
  HECATON_BUILD_DIR   where the build copy lives

.PARAMETER Force
Build and install even if that commit is already installed.

.PARAMETER NoOpen
Do not open Hecaton again afterwards.
#>

[CmdletBinding()]
param(
  [switch]$Force,
  [switch]$NoOpen
)

# Windows PowerShell 5.1, which comes with Windows, runs this script: it uses
# nothing that only PowerShell 7 has.
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Say([string]$Message) {
  Write-Host $Message
}

function Fail([string]$Message) {
  [Console]::Error.WriteLine("install-windows: $Message")
  exit 1
}

# Runs a program with its arguments, and fails when it does.
function Invoke-Checked([string]$Program, [string[]]$Arguments) {
  & $Program @Arguments
  if ($LASTEXITCODE -ne 0) {
    Fail "$Program $($Arguments -join ' ') failed with exit code $LASTEXITCODE."
  }
}

if ($env:OS -ne 'Windows_NT') { Fail 'this script is for Windows.' }
if (-not (Get-Command git -ErrorAction SilentlyContinue)) { Fail 'git was not found.' }
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
  Fail 'npm was not found. Install Node (the version is in .tool-versions).'
}

$repoRoot = Split-Path -Parent $PSScriptRoot
$buildDir = $env:HECATON_BUILD_DIR
if (-not $buildDir) { $buildDir = Join-Path $env:LOCALAPPDATA 'hecaton-build' }
$src = Join-Path $buildDir 'src'
$stamp = Join-Path $buildDir 'installed'
# Where the installer puts Hecaton for the current user. It is given to the
# installer, so that this script knows where Hecaton.exe is.
$installDir = Join-Path $env:LOCALAPPDATA 'Programs\hecaton'
$exe = Join-Path $installDir 'Hecaton.exe'

# 1. Get the latest main into the build copy.
$remote = & git -C $repoRoot remote get-url origin
if ($LASTEXITCODE -ne 0) { Fail "$repoRoot has no origin to build from." }
New-Item -ItemType Directory -Force -Path $buildDir | Out-Null
if (-not (Test-Path -LiteralPath (Join-Path $src '.git'))) {
  Say "Creating the build copy in $src"
  Invoke-Checked git @('clone', '--quiet', $remote, $src)
}
Invoke-Checked git @('-C', $src, 'remote', 'set-url', 'origin', $remote)
Invoke-Checked git @('-C', $src, 'fetch', '--quiet', '--prune', 'origin')
# The build copy is this script's own, so anything left in it can go.
Invoke-Checked git @('-C', $src, 'checkout', '--quiet', '--force', '--detach', 'origin/main')
$commit = & git -C $src rev-parse HEAD
$subject = & git -C $src log -1 '--format=%h %s'
Say "Latest main: $subject"

# 2. Stop here if that commit is already installed.
if (-not $Force -and (Test-Path -LiteralPath $exe) -and (Test-Path -LiteralPath $stamp) -and
  ((Get-Content -LiteralPath $stamp -Raw) -eq $commit)) {
  Say 'Already installed. Nothing to do (use -Force to build it again).'
  exit 0
}

# 3. Build. npm run package builds the installer for this PC into dist.
$dist = Join-Path $src 'dist'
if (Test-Path -LiteralPath $dist) { Remove-Item -LiteralPath $dist -Recurse -Force }
Push-Location -LiteralPath $src
try {
  Say "Building with Node $(& node --version) ..."
  Invoke-Checked npm @('ci', '--no-audit', '--no-fund')
  Invoke-Checked npm @('run', 'package')
} finally {
  Pop-Location
}

$installers = @(Get-ChildItem -LiteralPath $dist -File |
    Where-Object { $_.Name -like 'Hecaton Setup *.exe' -and $_.Name -notlike '*uninstaller*' })
if ($installers.Count -ne 1) { Fail "the build did not produce one installer in $dist" }
$installer = $installers[0].FullName

# 4. Close Hecaton if it is open. Only the app's window counts: the report
#    command runs the same Hecaton.exe with no window, and must not be
#    mistaken for it.
$running = @(Get-Process -Name Hecaton -ErrorAction SilentlyContinue |
    Where-Object { $_.Path -eq $exe -and $_.MainWindowHandle -ne [IntPtr]::Zero })
$wasRunning = $running.Count -gt 0
if ($wasRunning) {
  Say 'Closing Hecaton (its sessions keep running) ...'
  foreach ($app in $running) { [void]$app.CloseMainWindow() }
  foreach ($app in $running) {
    if (-not $app.WaitForExit(20000)) { Fail 'Hecaton did not close. Quit it and run this again.' }
  }
}

# 5. Install. /S runs the installer with no questions, and /D, which must come
#    last and is not quoted, says where Hecaton goes.
$setup = Start-Process -FilePath $installer -ArgumentList "/S /D=$installDir" -Wait -PassThru
if ($setup.ExitCode -ne 0) { Fail "the installer failed with exit code $($setup.ExitCode)." }
if (-not (Test-Path -LiteralPath $exe)) { Fail "the installer did not install $exe" }
Set-Content -LiteralPath $stamp -Value $commit -NoNewline

Say "Installed $exe ($(& git -C $src log -1 --format=%h))."
if ($wasRunning -and -not $NoOpen) {
  Start-Process -FilePath $exe
  Say 'Opened Hecaton again.'
}
