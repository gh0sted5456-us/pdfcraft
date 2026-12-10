param([Parameter(Mandatory)] [string] $WebBundle, [string] $Output = '')
$ErrorActionPreference = 'Stop'
$source = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
. (Join-Path $source 'packaging/windows/project-inputs.ps1')
Set-ProjectBuildEnvironment $source
$project = Get-ProjectRoot $source
if (-not $Output) { $Output = Join-Path $project '.build/android-preview' }
$Output = Resolve-ProjectPhysicalPath $Output
if ([IO.Path]::GetPathRoot($Output) -notin @('D:\','F:\')) { throw 'Android output must physically reside on D: or F:.' }
if (Test-Path -LiteralPath $Output) { throw 'Choose an unused output directory; preserve previous candidates on H: before replacing them.' }
$WebBundle = Resolve-ProjectPhysicalPath $WebBundle
if ([IO.Path]::GetPathRoot($WebBundle) -notin @('D:\','F:\') -or -not (Test-Path -LiteralPath (Join-Path $WebBundle 'pdfcraft-web_bg.wasm'))) { throw 'Supply the verified shared browser WASM bundle on D: or F:.' }
$jdk = Join-Path $project 'dependencies/jdk-17/jdk-17.0.21.1+2'
$tools = Join-Path $project 'dependencies/android-sdk-inputs/build-tools-35.0.0/android-15'
$platform = Join-Path $project 'dependencies/android-sdk-inputs/platforms-android-35/android-35/android.jar'
foreach ($file in @("$jdk/bin/javac.exe","$tools/aapt2.exe",$platform)) { if (-not (Test-Path -LiteralPath $file)) { throw "Missing project-owned Android build input: $file" } }
$env:JAVA_HOME = $jdk
$env:ANDROID_USER_HOME = Join-Path $project '.build/android-user'
New-Item -ItemType Directory $env:ANDROID_USER_HOME -Force | Out-Null
$env:PATH = "$jdk/bin;$env:PATH"
foreach ($dir in @($Output,"$Output/classes","$Output/dex","$Output/res/drawable","$Output/assets")) { New-Item -ItemType Directory $dir | Out-Null }
function Invoke-Checked([string] $Command, [object[]] $Arguments) { & $Command @Arguments; if ($LASTEXITCODE) { throw "$Command failed with $LASTEXITCODE" } }
Invoke-Checked 'node' @((Join-Path $PSScriptRoot 'test-save.cjs'))
foreach ($file in Get-ChildItem -LiteralPath $WebBundle -File) {
  if ($file.Extension -eq '.wasm' -or $file.Name -in @('pdfcraft-web.js','pdfcraft-ocr-worker.js','pdfcraft-ocr-worker_loader.js','viewer.css') -or $file.Name -match '^(LICENSE|NOTICE|ATTRIBUTION|OFL)') { Copy-Item -LiteralPath $file.FullName -Destination "$Output/assets" }
}
Copy-Item -LiteralPath (Join-Path $WebBundle 'models') -Destination "$Output/assets/models" -Recurse
Copy-Item -LiteralPath (Join-Path $WebBundle 'snippets') -Destination "$Output/assets/snippets" -Recurse
foreach ($file in @('viewer.html','android.js','mobile.css')) { Copy-Item -LiteralPath (Join-Path $PSScriptRoot $file) -Destination "$Output/assets" }
Copy-Item -LiteralPath (Join-Path $source 'assets/app-icon/hicolor/128x128/apps/ai.storyteller.pdfcraft.png') -Destination "$Output/assets/runic.png"
Copy-Item -LiteralPath (Join-Path $source 'assets/app-icon/hicolor/128x128/apps/ai.storyteller.pdfcraft.png') -Destination "$Output/res/drawable/runic.png"
Invoke-Checked "$jdk/bin/javac.exe" @('--release','8','-classpath',$platform,'-d',"$Output/classes",(Join-Path $PSScriptRoot 'MainActivity.java'))
New-Item -ItemType Directory "$Output/test-classes" | Out-Null
Invoke-Checked "$jdk/bin/javac.exe" @('--release','8','-classpath',"$Output/classes;$platform",'-d',"$Output/test-classes",(Join-Path $PSScriptRoot 'TestBoundaries.java'))
Invoke-Checked "$jdk/bin/java.exe" @("-Djava.io.tmpdir=$env:TEMP",'-cp',"$Output/test-classes;$Output/classes;$platform",'TestBoundaries',"$Output/copier-test.pdf")
Invoke-Checked "$jdk/bin/jar.exe" @('--create','--file',"$Output/classes.jar",'-C',"$Output/classes",'.')
Invoke-Checked "$jdk/bin/java.exe" @("-Djava.io.tmpdir=$env:TEMP",'-cp',"$tools/lib/d8.jar",'com.android.tools.r8.D8','--lib',$platform,'--min-api','29','--output',"$Output/dex","$Output/classes.jar")
Invoke-Checked "$tools/aapt2.exe" @('compile','--dir',"$Output/res",'-o',"$Output/resources.zip")
Invoke-Checked "$tools/aapt2.exe" @('link','-o',"$Output/unsigned.apk",'-I',$platform,'--manifest',(Join-Path $PSScriptRoot 'AndroidManifest.xml'),'--min-sdk-version','29','--target-sdk-version','35','--version-code','1022001','--version-name','1.0.22-preview.1',"$Output/resources.zip")
# aapt2 on Windows writes backslashes inside nested asset names; jar normalizes them for AssetManager.
Invoke-Checked "$jdk/bin/jar.exe" @('--update','--file',"$Output/unsigned.apk",'-C',$Output,'assets','-C',"$Output/dex",'classes.dex')
$entries = & "$jdk/bin/jar.exe" tf "$Output/unsigned.apk"
if ($LASTEXITCODE -or ($entries | Where-Object { $_.Contains('\') }) -or -not ($entries | Where-Object { $_ -match '^assets/snippets/[^/]+/inline0\.js$' }) -or 'assets/models/text-detection.onnx' -notin $entries) { throw 'APK assets are incomplete or use invalid ZIP path separators.' }
Invoke-Checked "$tools/zipalign.exe" @('-f','4',"$Output/unsigned.apk","$Output/aligned.apk")
$signing = Join-Path $project 'dependencies/android-signing'
New-Item -ItemType Directory $signing -Force | Out-Null
$key = Join-Path $signing 'runic-preview.jks'
if (-not (Test-Path -LiteralPath $key)) {
  # Preview identity only. Production distribution needs the owner's separate long-lived signing key.
  Invoke-Checked "$jdk/bin/keytool.exe" @('-genkeypair','-keystore',$key,'-alias','runic-preview','-storepass','android','-keypass','android','-keyalg','RSA','-keysize','3072','-validity','3650','-dname','CN=Runic Preview')
}
$apk = Join-Path $Output 'Runic-1.0.22.1-android-preview.apk'
Invoke-Checked "$jdk/bin/java.exe" @("-Djava.io.tmpdir=$env:TEMP",'-jar',"$tools/lib/apksigner.jar",'sign','--ks',$key,'--ks-key-alias','runic-preview','--ks-pass','pass:android','--key-pass','pass:android','--v4-signing-enabled','false','--out',$apk,"$Output/aligned.apk")
Invoke-Checked "$jdk/bin/java.exe" @("-Djava.io.tmpdir=$env:TEMP",'-jar',"$tools/lib/apksigner.jar",'verify','--verbose','--print-certs',$apk)
Invoke-Checked "$tools/aapt2.exe" @('dump','badging',$apk)
"$((Get-FileHash -LiteralPath $apk -Algorithm SHA256).Hash.ToLowerInvariant())  $([IO.Path]::GetFileName($apk))" | Set-Content "$Output/SHA256SUMS.txt" -Encoding utf8NoBOM
Write-Output "Android preview: $apk"
