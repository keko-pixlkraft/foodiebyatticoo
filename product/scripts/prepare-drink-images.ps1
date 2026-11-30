param([string[]]$DrinkIds = @())
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$productRoot = Split-Path -Parent $PSScriptRoot
$workspaceRoot = Split-Path -Parent $productRoot
$catalog = Get-Content -LiteralPath (Join-Path $productRoot 'public/mizora-drinks.json') -Raw | ConvertFrom-Json
$targetDirectory = Join-Path $productRoot 'public/assets/mizora-drinks'
New-Item -ItemType Directory -Path $targetDirectory -Force | Out-Null
$encoder = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object MimeType -eq 'image/jpeg'
$parameters = [System.Drawing.Imaging.EncoderParameters]::new(1)
$parameters.Param[0] = [System.Drawing.Imaging.EncoderParameter]::new([System.Drawing.Imaging.Encoder]::Quality,[long]89)
$preparedCount = 0
foreach ($drink in $catalog.dishes) {
 if ($DrinkIds.Count -gt 0 -and $DrinkIds -notcontains $drink.id) { continue }
 $preparedCount++
 $image = [System.Drawing.Image]::FromFile((Join-Path $workspaceRoot ('reference/mizora-drinks-25/incoming/' + $drink.importSource.filename)))
 $crop = $drink.media.subjectCrop
 $rect = [System.Drawing.RectangleF]::new($crop[0]*$image.Width,$crop[1]*$image.Height,$crop[2]*$image.Width,$crop[3]*$image.Height)
 foreach ($variant in @('subject','backdrop')) {
  $sourceRect = if ($variant -eq 'subject') {$rect} else {[System.Drawing.RectangleF]::new(0,0,$image.Width,$image.Height)}
  $scale = [math]::Min(1,1440/[math]::Max($sourceRect.Width,$sourceRect.Height))
  $bitmap = [System.Drawing.Bitmap]::new([int]($sourceRect.Width*$scale),[int]($sourceRect.Height*$scale))
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $graphics.DrawImage($image,[System.Drawing.RectangleF]::new(0,0,$bitmap.Width,$bitmap.Height),$sourceRect,[System.Drawing.GraphicsUnit]::Pixel)
  $bitmap.Save((Join-Path $targetDirectory ($drink.id+'-'+$variant+'.jpg')),$encoder,$parameters)
  $graphics.Dispose(); $bitmap.Dispose()
 }
 $image.Dispose()
}
$parameters.Dispose()
Write-Output ('Prepared subject/backdrop assets for '+$preparedCount+' individually reviewed drinks; originals unchanged.')
