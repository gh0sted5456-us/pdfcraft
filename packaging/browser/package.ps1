<# Builds local development bundles. Consumer distribution additionally needs Chrome store publication / Mozilla signing. #>
param([switch] $SkipBuild, [string] $Output = '')
$ErrorActionPreference = 'Stop'
$source = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
. (Join-Path $source 'packaging/windows/project-inputs.ps1')
Set-ProjectBuildEnvironment $source
$project = Get-ProjectRoot $source
if (-not $Output) { $Output = Join-Path $project '.build/browser-preview' }
$Output = Resolve-ProjectPhysicalPath $Output
if ([IO.Path]::GetPathRoot($Output) -notin @('D:\','F:\')) { throw 'Browser output must physically reside on D: or F:.' }
if (Test-Path -LiteralPath $Output) { throw 'Choose an unused output directory; preserve previous candidates on H: before replacing them.' }
$bindgen = Join-Path $project 'dependencies/wasm-bindgen-0.2.129/wasm-bindgen.exe'
if (-not (Test-Path -LiteralPath $bindgen)) { throw 'Project-owned wasm-bindgen 0.2.129 is required; see packaging/browser/README.md.' }
New-Item -ItemType Directory $Output | Out-Null
Push-Location $source
try {
  $env:CARGO_BUILD_JOBS = '2'
  $env:CARGO_PROFILE_RELEASE_DEBUG = '0'
  $env:CARGO_INCREMENTAL = '0'
  & node (Join-Path $PSScriptRoot 'test-browser.cjs')
  if ($LASTEXITCODE) { throw 'Browser boundary checks failed.' }
  if (-not $SkipBuild) {
    cargo build --locked --release --target wasm32-unknown-unknown -p pdfcraft-web -p pdfcraft-ocr-worker
    if ($LASTEXITCODE) { throw 'WASM build failed.' }
  }
  $shared = Join-Path $Output 'shared'
  New-Item -ItemType Directory $shared | Out-Null
  foreach ($app in @('pdfcraft-web','pdfcraft-ocr-worker')) {
    $wasm = Join-Path $env:CARGO_TARGET_DIR "wasm32-unknown-unknown/release/$app.wasm"
    if (-not (Test-Path -LiteralPath $wasm)) { throw "Missing WASM artifact: $wasm" }
    & $bindgen $wasm --target web --out-name $app --out-dir $shared --no-typescript
    if ($LASTEXITCODE) { throw "$app JavaScript binding generation failed." }
  }
  "import init from './pdfcraft-ocr-worker.js'; await init();" | Set-Content (Join-Path $shared 'pdfcraft-ocr-worker_loader.js') -Encoding utf8NoBOM
  foreach ($file in @('common.js','background.js','viewer.html','viewer.css','viewer.js','options.html','options.js')) { Copy-Item -LiteralPath (Join-Path $PSScriptRoot $file) -Destination $shared }
  $icons = New-Item -ItemType Directory (Join-Path $shared 'icons')
  foreach ($size in @(16,48,128)) { Copy-Item -LiteralPath (Join-Path $source "assets/app-icon/hicolor/${size}x${size}/apps/ai.storyteller.pdfcraft.png") -Destination (Join-Path $icons.FullName "$size.png") }
  foreach ($file in @('LICENSE-MIT','LICENSE-APACHE','NOTICE','ATTRIBUTION.md')) { Copy-Item -LiteralPath (Join-Path $source $file) -Destination $shared }
  Copy-Item -LiteralPath (Join-Path $source 'assets/app-icon/LICENSE-document.txt') -Destination $shared
  Copy-Item -LiteralPath (Join-Path $source 'assets/icons/LICENSE-simple-icons.txt') -Destination $shared
  Get-ChildItem -LiteralPath (Join-Path $source 'assets/fonts') -Filter 'OFL*' -File -Recurse | ForEach-Object { Copy-Item -LiteralPath $_.FullName -Destination $shared }
  $models = Join-Path $project 'dependencies/ocr-models'
  cargo xtask models $models
  if ($LASTEXITCODE) { throw 'Model verification failed.' }
  $packagedModels = New-Item -ItemType Directory (Join-Path $shared 'models')
  foreach ($file in @('text-detection.onnx','text-recognition.onnx','text-detection.onnx.LICENCE.txt','text-recognition.onnx.LICENCE.txt','ATTRIBUTION.txt')) { Copy-Item -LiteralPath (Join-Path $models $file) -Destination $packagedModels.FullName }
  # Embedded craft-fonts faces keep their own OFL notices in every distribution.
  . (Join-Path $source 'packaging/windows/font-notices.ps1')
  foreach ($notice in @(Get-CraftFontNotices (Join-Path $project 'craft-fonts') $true)) {
    Copy-Item -LiteralPath $notice.FullName -Destination (Join-Path $shared "OFL-$($notice.Directory.Name).txt")
  }
  foreach ($browser in @('chrome','firefox')) {
    $bundle = Join-Path $Output "runic-$browser"
    Copy-Item -LiteralPath $shared -Destination $bundle -Recurse
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot "manifest.$browser.json") -Destination (Join-Path $bundle 'manifest.json')
    Compress-Archive -Path (Join-Path $bundle '*') -DestinationPath (Join-Path $Output "Runic-$browser-1.0.22.1-preview.zip") -CompressionLevel Optimal
  }
  Get-ChildItem -LiteralPath $Output -Filter '*.zip' -File | ForEach-Object { "$((Get-FileHash $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant())  $($_.Name)" } | Set-Content (Join-Path $Output 'SHA256SUMS.txt') -Encoding utf8NoBOM
  Write-Output "Development bundles: $Output"
} finally { Pop-Location }
