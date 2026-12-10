param([Parameter(Mandatory)][string]$FingerprintRoot)
$ErrorActionPreference='Stop'
$source=Join-Path $PSScriptRoot '../../crates/ui-egui'
$latest=Get-ChildItem -LiteralPath $FingerprintRoot -Directory -Filter 'pdfcraft-ui-egui-*' |
 ForEach-Object {Get-ChildItem -LiteralPath $_.FullName -File -Filter 'run-build-script*.json'} |
 Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 1
if(-not $latest){throw 'UI build-script fingerprint missing'}
$value=Get-Content -LiteralPath $latest.FullName -Raw|ConvertFrom-Json
$paths=@(foreach($entry in $value.local){if($entry.RerunIfChanged){$entry.RerunIfChanged.paths}})
if(-not @($paths|Where-Object {$_ -match '(^|[/\\])i18n-lion$'}).Count){throw 'Overlay directory must be watched so newly added locales are detected'}
foreach($path in $paths){
 $full=if([IO.Path]::IsPathFullyQualified($path)){$path}else{Join-Path $source $path}
 if(-not (Test-Path -LiteralPath $full)){throw "Missing input would force repeated builds: $path"}
}
'UI build-input watch checks passed'