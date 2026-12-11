$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'version.ps1')
$old = 1022001
foreach ($release in @('1.0.23','1.0.24','1.1.0','2.0.0')) {
    $next = Get-RunicAndroidVersion "[workspace.package]`nversion = `"$release`""
    if ($next.code -le $old -or $next.release -cne $release) { throw 'Android updates must have increasing versions.' }
    $old = $next.code
}
foreach ($release in @('1.100.0','1.0.1000','21.0.0','1.0.24-beta','invalid')) {
    $rejected = $false
    try { Get-RunicAndroidVersion "[workspace.package]`nversion = `"$release`"" | Out-Null } catch { $rejected = $true }
    if (-not $rejected) { throw "Invalid version accepted: $release" }
}
'Android update version checks passed.'
