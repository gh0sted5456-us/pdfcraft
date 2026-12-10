# Verify the actual workflow's tag guard without network or repository mutations.
$ErrorActionPreference = 'Stop'
$source = Get-Content (Join-Path $PSScriptRoot '../../.github/workflows/runic-release.yml') -Raw
$guard = [regex]::Match($source,'(?ms)^          function Assert-Tag \{\r?\n.*?^          \}')
if (-not $guard.Success) { throw 'Release tag guard not found' }
$code = ($guard.Value -split '\r?\n' | ForEach-Object { $_.Substring(10) }) -join "`n"
. ([scriptblock]::Create($code))
$tag = 'fork-v1.0.16'; $head = 'a' * 40
function git {
  if (($args -join ' ') -cne "ls-remote origin refs/tags/$tag refs/tags/$tag^{}") { throw 'Unexpected Git request' }
  $global:LASTEXITCODE = $script:tagCase.exit
  return $script:tagCase.refs
}
$cases = @(
  @{name='lightweight';refs=@("$head`trefs/tags/$tag");exit=0;error=''},
  @{name='annotated';refs=@("$('b' * 40)`trefs/tags/$tag","$head`trefs/tags/$tag^{}");exit=0;error=''},
  @{name='missing';refs=@();exit=0;error='missing'},
  @{name='network-failed';refs=@("$head`trefs/tags/$tag");exit=1;error='missing'},
  @{name='changed-lightweight';refs=@("$('b' * 40)`trefs/tags/$tag");exit=0;error='changed'},
  @{name='changed-annotated';refs=@("$head`trefs/tags/$tag","$('b' * 40)`trefs/tags/$tag^{}");exit=0;error='changed'}
)
foreach ($case in $cases) {
  $script:tagCase = $case
  $failure = $null
  try { Assert-Tag } catch { $failure = $_.Exception.Message }
  if ($case.error) {
    if (-not $failure -or $failure -notmatch $case.error) { throw "Tag guard case $($case.name) failed: $failure" }
  } elseif ($failure) { throw "Valid tag case $($case.name) failed: $failure" }
}
Write-Output "Runic release tag guard: $($cases.Count) cases passed"