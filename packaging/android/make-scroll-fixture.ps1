param([Parameter(Mandatory)][string] $Cli, [Parameter(Mandatory)][string] $Output)
$ErrorActionPreference = 'Stop'
$source = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
. (Join-Path $source 'packaging/windows/project-inputs.ps1')
Set-ProjectBuildEnvironment $source
$project = Get-ProjectRoot $source
$Output = Resolve-ProjectPhysicalPath $Output
$Cli = Resolve-ProjectPhysicalPath $Cli
foreach ($path in @($Output,$Cli)) {
    if ([IO.Path]::GetPathRoot($path) -notin @('D:\','F:\') -or -not $path.StartsWith($project + [IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)) { throw 'Use this project''s own D:/F: fixture and CLI paths.' }
}
if (Test-Path -LiteralPath $Output) { throw 'Choose an unused fixture output directory.' }
New-Item -ItemType Directory $Output | Out-Null
Add-Type -AssemblyName System.Drawing
$fonts = [Drawing.Text.PrivateFontCollection]::new()
$fonts.AddFontFile((Join-Path $source 'assets/fonts/Inter-Regular.ttf'))
$bitmap = [Drawing.Bitmap]::new(2550,3300)
$graphics = [Drawing.Graphics]::FromImage($bitmap)
$font = [Drawing.Font]::new($fonts.Families[0],36)
try {
    $graphics.Clear([Drawing.Color]::Ivory)
    for ($row=0; $row -lt 45; $row++) { $graphics.DrawString("Runic generated scan fixture, row $row. Page reading and scrolling check.",$font,[Drawing.Brushes]::Black,80,(80+$row*68)) }
    $bitmap.Save((Join-Path $Output 'generated-scan.jpg'),[Drawing.Imaging.ImageFormat]::Jpeg)
} finally { $font.Dispose(); $graphics.Dispose(); $bitmap.Dispose(); $fonts.Dispose() }
$steps = @(@{tool='doc_create';args=@{from='images';dpi=300;paths=@((Join-Path $Output 'generated-scan.jpg'))*8}},@{tool='doc_save';args=@{doc=1;path=(Join-Path $Output 'scan-fixture.pdf')}})
$steps | ConvertTo-Json -Depth 6 | Set-Content (Join-Path $Output 'steps.json')
& $Cli run --script (Join-Path $Output 'steps.json') --root $Output --report > (Join-Path $Output 'report.json')
if ($LASTEXITCODE) { throw 'Generated scanned PDF failed.' }
