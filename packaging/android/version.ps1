function Get-RunicAndroidVersion([string] $Manifest) {
    $match = [regex]::Match($Manifest, '(?s)\[workspace\.package\].*?version\s*=\s*"(\d+)\.(\d+)\.(\d+)"')
    if (-not $match.Success) { throw 'Expected a numeric workspace release version.' }
    $major = [long]$match.Groups[1].Value; $minor = [long]$match.Groups[2].Value; $patch = [long]$match.Groups[3].Value
    if ($major -gt 20 -or $minor -gt 99 -or $patch -gt 999) { throw 'Version exceeds the Android encoding range.' }
    $code = $major * 100000000 + $minor * 1000000 + $patch * 1000 + 1
    if ($code -le 0 -or $code -gt 2100000000) { throw 'Invalid Android versionCode.' }
    $release = "$major.$minor.$patch"
    [pscustomobject]@{ release=$release; name="$release-preview.1"; code=$code }
}
