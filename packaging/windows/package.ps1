<#
.SYNOPSIS
  Build, sign and package PdfCraft for Windows.

.DESCRIPTION
  Produces, in $env:DIST (default: dist/release):
    pdfcraft-<version>-windows-<arch>.msi            per-machine installer (WiX v5), with the File Explorer
                                                     thumbnail handler pdfcraft_thumbnails.dll
    pdfcraft-<version>-windows-<arch>-portable.zip   pdfcraft.exe + pdfcraft-cli.exe + models\ + portable.txt

  The binaries link the C runtime statically (+crt-static), so neither the MSI nor the portable
  zip needs the Visual C++ redistributable. Signing is delegated to sign.ps1 (skipped with a
  warning when no signing secrets are set).

  Needs: Rust (MSVC toolchain + the target), curl and the network only for uncached OCR inputs, the Windows SDK (rc.exe, signtool.exe),
  and project-owned WiX v5 (or in CI: dotnet tool install --global wix --version 5.0.2)

.EXAMPLE
  pwsh packaging/windows/package.ps1 -Arch x64
  pwsh packaging/windows/package.ps1 -Arch x86 -SkipBuild   # set CRAFT_FONTS_DIR, or -BuiltWithoutCraftFonts
  pwsh packaging/windows/package.ps1 -Arch arm64     # cross-compiled; needs the MSVC ARM64 build tools
#>
param(
  [ValidateSet('x64', 'x86', 'arm64')] [string] $Arch = 'x64',
  [switch] $SkipBuild,
  [string] $PrinterPackage = '',
  [string] $BrowserBundle = '',
  # -SkipBuild only: the existing binaries were built without CRAFT_FONTS_DIR, so they embed no
  # craft-fonts faces. Without CRAFT_FONTS_DIR this assertion is required: package.ps1 cannot
  # otherwise know whether the binaries need the fonts' OFL notices.
  [switch] $BuiltWithoutCraftFonts
)
$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
. (Join-Path $PSScriptRoot 'project-inputs.ps1')
$Root = Join-Path (Get-ProjectRoot $Root) (Split-Path $Root -Leaf)
Set-ProjectBuildEnvironment $Root -WithoutCraftFonts:$BuiltWithoutCraftFonts
Push-Location $Root
try {

if ($BuiltWithoutCraftFonts -and -not $SkipBuild) {
  throw '-BuiltWithoutCraftFonts describes an existing build made without CRAFT_FONTS_DIR; use it only with -SkipBuild.'
}
if ($BuiltWithoutCraftFonts -and $env:CRAFT_FONTS_DIR) {
  throw '-BuiltWithoutCraftFonts cannot be combined with CRAFT_FONTS_DIR.'
}
if ($SkipBuild -and -not $env:CRAFT_FONTS_DIR -and -not $BuiltWithoutCraftFonts) {
  throw 'package.ps1 -SkipBuild needs CRAFT_FONTS_DIR to stage the OFL notices of embedded craft-fonts, or -BuiltWithoutCraftFonts when the binaries were built without it.'
}

function Invoke-Native([string] $What, [scriptblock] $Block) {
  Write-Output "==> $What"
  & $Block
  if ($LASTEXITCODE -ne 0) { throw "$What failed with exit code $LASTEXITCODE" }
}

# The version lives in one place: [workspace.package] version in the root Cargo.toml.
$Version = $env:PDFCRAFT_VERSION
if (-not $Version) {
  $inPkg = $false
  foreach ($line in Get-Content (Join-Path $Root 'Cargo.toml')) {
    if ($line -match '^\s*\[') { $inPkg = ($line.Trim() -eq '[workspace.package]'); continue }
    if ($inPkg -and $line -match '^\s*version\s*=\s*"([^"]+)"') { $Version = $Matches[1]; break }
  }
}
if (-not $Version) { throw 'could not read [workspace.package] version from Cargo.toml' }
# MSI ProductVersion is numeric (major.minor.build); pre-release tags are dropped there.
$MsiVersion = ($Version -split '-')[0]

$Target = switch ($Arch) { 'x64' { 'x86_64-pc-windows-msvc' } 'x86' { 'i686-pc-windows-msvc' } 'arm64' { 'aarch64-pc-windows-msvc' } }
$Dist = if ($env:DIST) { $env:DIST } else { Join-Path $Root 'dist\release' }
$TargetDir = if ($env:CARGO_TARGET_DIR) { $env:CARGO_TARGET_DIR } else { Join-Path $Root 'target' }
New-Item -ItemType Directory -Force -Path $Dist | Out-Null

if (-not $env:PDFCRAFT_BUILD_SHA) { $env:PDFCRAFT_BUILD_SHA = (git -C $Root rev-parse HEAD 2>$null) }
if (-not $env:PDFCRAFT_BUILD_DATE) { $env:PDFCRAFT_BUILD_DATE = (Get-Date).ToUniversalTime().ToString('yyyy-MM-dd') }

Write-Output "Runic $Version for Windows $Arch ($Target)"

if (-not $SkipBuild) {
  # Static CRT: no VC++ redistributable needed. Scoped to the target so host build scripts and
  # proc-macros are unaffected.
  $flagVar = 'CARGO_TARGET_' + ($Target.ToUpper() -replace '-', '_') + '_RUSTFLAGS'
  [Environment]::SetEnvironmentVariable($flagVar, '-C target-feature=+crt-static')
  # Fail the build (rather than warn) if the icon/VERSIONINFO can't be embedded.
  $env:PDFCRAFT_REQUIRE_WINRES = '1'
  Invoke-Native "cargo build ($Target)" { cargo build --release --locked -p pdfcraft -p pdfcraft-cli -p pdfcraft-thumbnails --target $Target }
}

$Bin = Join-Path $TargetDir "$Target\release"

# Check both binaries' PE headers before packaging. Machine (COFF header) must match -Arch, so an
# x64 build can never ship labelled arm64 (#61). Subsystem (optional header): 2 = Windows GUI,
# 3 = console. The app must be GUI (no console window opens with it, #57); the CLI must stay
# console so its output reaches the terminal.
. (Join-Path $PSScriptRoot 'pe.ps1')
$Machine = switch ($Arch) { 'x64' { 0x8664 } 'x86' { 0x14C } 'arm64' { 0xAA64 } }
foreach ($check in @(@('pdfcraft.exe', 2), @('pdfcraft-cli.exe', 3))) {
  Assert-PeHeader (Join-Path $Bin $check[0]) $Machine $check[1]
}
# The thumbnail handler is loaded into Explorer's thumbnail process, so it must match its machine too.
$h = Get-PeHeader (Join-Path $Bin 'pdfcraft_thumbnails.dll')
if ($h.Machine -ne $Machine) { throw "pdfcraft_thumbnails.dll is for machine 0x$('{0:X}' -f $h.Machine), expected 0x$('{0:X}' -f $Machine) ($Arch)" }
Write-Output "ok pdfcraft_thumbnails.dll: $Arch"
$Stage = Join-Path $TargetDir "windows-package\$Arch"
Remove-Item -Recurse -Force $Stage -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force -Path $Stage | Out-Null
Copy-Item (Join-Path $Bin 'pdfcraft.exe'), (Join-Path $Bin 'pdfcraft-cli.exe'), (Join-Path $Bin 'pdfcraft_thumbnails.dll') $Stage
$HasPrinterPackage = 0
if ($PrinterPackage) {
  if ($Arch -ne 'x64') { throw 'The bundled virtual printer package currently targets x64' }
  $PrinterPackage = (Resolve-Path -LiteralPath $PrinterPackage).Path
  $PrinterStage = Join-Path $Stage 'printer'
  New-Item -ItemType Directory -Path $PrinterStage -Force | Out-Null
  Copy-Item -LiteralPath $PrinterPackage -Destination (Join-Path $PrinterStage 'PdfCraft.Printer.msix')
  Copy-Item -LiteralPath (Join-Path $Bin 'pdfcraft_printer.dll') -Destination $PrinterStage
  Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'printer/Printer.pdc') -Destination $PrinterStage
  $HasPrinterPackage = 1
}
# The document icon embeds Lucide artwork: carry its ISC notice and the project licences
# beside the binaries in both distributions.
foreach ($f in 'LICENSE-MIT', 'LICENSE-APACHE', 'NOTICE') {
  Copy-Item (Join-Path $Root $f) $Stage
}
Copy-Item (Join-Path $Root 'assets\app-icon\LICENSE-document.txt') $Stage
Copy-Item (Join-Path $Root 'assets\icons\LICENSE-simple-icons.txt') $Stage

& (Join-Path $PSScriptRoot 'sign.ps1') (Join-Path $Stage 'pdfcraft.exe') (Join-Path $Stage 'pdfcraft-cli.exe') (Join-Path $Stage 'pdfcraft_thumbnails.dll')

# OCR models (#103): the app looks in models\ beside pdfcraft.exe. `cargo xtask models` fetches every
# ATTRIBUTION.toml `kind = "model"` file (verified by SHA-256) with its licence and ATTRIBUTION.txt;
# the MSI and the portable zip take the whole folder, so new models ship without naming them here.
$Models = Join-Path $Stage 'models'
New-Item -ItemType Directory -Force -Path $Models | Out-Null
# Seed from project-owned, hash-checked inputs; xtask verifies them again before packaging.
$LocalModels = Join-Path $Root 'assets/models'
if (Test-Path -LiteralPath $LocalModels) { Copy-Item (Join-Path $LocalModels '*') $Models }
Push-Location $Root
try { Invoke-Native 'cargo xtask models' { cargo xtask models $Models } } finally { Pop-Location }
Remove-Item -Force (Join-Path $Models '*.part') -ErrorAction SilentlyContinue
if (-not (Test-Path (Join-Path $Models 'ATTRIBUTION.txt')) -or -not (Get-ChildItem (Join-Path $Models '*.LICENCE.txt'))) {
  throw "no OCR models in $Models after cargo xtask models"
}

# ---- font notices for the MSI ------------------------------------------------------------------
# The portable ZIP already carries these notices; stage the complete files before MSI creation too.
$Docs = Join-Path $Stage 'font-licences'
New-Item -ItemType Directory -Force -Path $Docs | Out-Null
$HasCraftFontLicences = 0
if ($env:CRAFT_FONTS_DIR) {
  . (Join-Path $PSScriptRoot 'font-notices.ps1')
  # Validate both native manifests before copying anything. One family's notice cannot
  # stand in for another's; retain complete files, including copyright and reserved names.
  $fontNotices = @(Get-CraftFontNotices $env:CRAFT_FONTS_DIR (Test-Path Env:CRAFT_FONTS_REQUIRED))
  foreach ($ofl in $fontNotices) {
    Copy-Item -LiteralPath $ofl.FullName -Destination (Join-Path $Docs "OFL-$($ofl.Directory.Name).txt")
    $HasCraftFontLicences = 1
  }
}
# ---- end font notices for the MSI --------------------------------------------------------------

# ---- MSI ---------------------------------------------------------------------------------------
$HasBrowserExtensions = 0
if ($BrowserBundle) {
  $BrowserBundle = Resolve-ProjectPhysicalPath $BrowserBundle
  if ([IO.Path]::GetPathRoot($BrowserBundle) -notin @('D:\','F:\')) { throw 'Browser bundle inputs must physically reside on D: or F:.' }
  foreach ($browser in @('chrome','firefox')) {
    $bundle = Join-Path $BrowserBundle "runic-$browser"
    foreach ($file in @('manifest.json','pdfcraft-web.js','pdfcraft-web_bg.wasm','pdfcraft-ocr-worker_bg.wasm','NOTICE','LICENSE-MIT','LICENSE-APACHE')) {
      if (-not (Test-Path -LiteralPath (Join-Path $bundle $file) -PathType Leaf)) { throw "Incomplete $browser extension: $file" }
    }
    foreach ($file in @('common.js','background.js','viewer.html','viewer.css','viewer.js','options.html','options.js')) {
      if ((Get-FileHash -LiteralPath (Join-Path $bundle $file)).Hash -ne (Get-FileHash -LiteralPath (Join-Path $Root "packaging/browser/$file")).Hash) { throw "Stale $browser extension: $file" }
    }
  }
  $HasBrowserExtensions = 1
}
$Msi = Join-Path $Dist "pdfcraft-$Version-windows-$Arch.msi"
Invoke-Native 'wix build' {
  Invoke-ProjectWix build (Join-Path $PSScriptRoot 'pdfcraft.wxs') -arch $Arch `
    (Join-Path $PSScriptRoot 'installer-ui.wxs') `
    -d "Version=$MsiVersion" -d "BinDir=$Stage" -d "ModelsDir=$Models" -d "IconPath=$(Join-Path $Root 'assets\app-icon\pdfcraft.ico')" `
    -d "DocsDir=$Docs" -d "HasCraftFontLicences=$HasCraftFontLicences" -d "HasPrinterPackage=$HasPrinterPackage" `
    -d "HasBrowserExtensions=$HasBrowserExtensions" -d "BrowserBundle=$BrowserBundle" -d "BrowserSetupGuide=$(Join-Path $PSScriptRoot 'browser-setup.html')" `
    -o $Msi
}
# Inspect the built MSI, not just the XML, before signing/publishing it. In a child process, so
# its Windows Installer database handle is gone before signtool opens the MSI.
Invoke-Native 'test-msi' {
  & (Get-Process -Id $PID).Path -NoProfile -File (Join-Path $PSScriptRoot 'test-msi.ps1') $Msi `
    -CraftFontLicences $HasCraftFontLicences -ExpectedFontNoticesDirectory $Docs -ExpectedPrinterPackage $PrinterPackage -ExpectedBrowserBundle $BrowserBundle
}
# wix writes its debug symbols (.wixpdb) next to the MSI; keep them out of the release assets.
Remove-Item -Force -ErrorAction SilentlyContinue ([IO.Path]::ChangeExtension($Msi, '.wixpdb'))
& (Join-Path $PSScriptRoot 'sign.ps1') $Msi

# ---- portable zip ------------------------------------------------------------------------------
$Portable = Join-Path $TargetDir "windows-package\Runic-$Version-windows-$Arch-portable"
Remove-Item -Recurse -Force $Portable -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force -Path $Portable | Out-Null
Copy-Item (Join-Path $Stage '*.exe') $Portable
foreach ($f in 'NOTICE', 'LICENSE-document.txt', 'LICENSE-simple-icons.txt') {
  Copy-Item (Join-Path $Stage $f) $Portable
}
Copy-Item -Recurse $Models (Join-Path $Portable 'models')
foreach ($f in 'README.md', 'ATTRIBUTION.md', 'LICENSE', 'LICENSE-MIT', 'LICENSE-APACHE') {
  $p = Join-Path $Root $f
  if (Test-Path $p) { Copy-Item $p $Portable }
}
New-Item -ItemType Directory -Force -Path (Join-Path $Portable 'docs') | Out-Null
Copy-Item (Join-Path $Root 'docs/lion-restoration-20261204.md') (Join-Path $Portable 'docs')
Copy-Item (Join-Path $Root 'docs/runic-branding-20261204.md') (Join-Path $Portable 'docs')
# Builds made with craft-fonts (CRAFT_FONTS_DIR, set for every release) embed its fonts: ship the
# same verified notices the MSI carries, fonts\<family>\OFL.txt -> OFL-<family>.txt.
if ($HasCraftFontLicences -eq 1) {
  Copy-Item (Join-Path $Docs 'OFL-*.txt') $Portable
}
# portable.txt beside pdfcraft.exe switches on portable mode: settings, logs, recovery files and new
# digital IDs go to PdfCraftData\ next to the exe instead of %APPDATA% (#157; see
# crates/ui-egui/src/portable.rs).
Copy-Item (Join-Path $PSScriptRoot 'portable.txt') $Portable
$Zip = Join-Path $Dist "pdfcraft-$Version-windows-$Arch-portable.zip"
Remove-Item -Force $Zip -ErrorAction SilentlyContinue
Compress-Archive -Path $Portable -DestinationPath $Zip

# Smoke-test the CLI when this machine can run it. An ARM64 build made on an x64 runner can't run
# here; .github/workflows/windows-arm64.yml installs and runs it on ARM64 instead.
$HostArch = [System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture.ToString().ToLowerInvariant()
if ($Arch -ne 'arm64' -or $HostArch -eq 'arm64') {
  Invoke-Native 'pdfcraft-cli --version' { & (Join-Path $Stage 'pdfcraft-cli.exe') --version }
} else {
  Write-Output "skipping pdfcraft-cli --version: an $Arch build doesn't run on this $HostArch machine"
}
Get-Item $Msi, $Zip | Format-Table Name, Length

} finally { Pop-Location }
