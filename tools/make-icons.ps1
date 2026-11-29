# Renders the app icons (airspace-blue square with a white aircraft) with System.Drawing.
Add-Type -AssemblyName System.Drawing
$out = Join-Path (Split-Path -Parent $PSScriptRoot) 'app\icons'
New-Item -ItemType Directory -Force $out | Out-Null

# Aircraft outline in a 0..100 box (same shape as app/icons/icon.svg).
$shape = @(50,8, 54,14, 54,38, 92,58, 92,66, 54,56, 54,78, 68,88, 68,94, 50,90, 32,94, 32,88, 46,78, 46,56, 8,66, 8,58, 46,38, 46,14)

function New-Icon([int]$size, [string]$name, [double]$inset) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.Clear([System.Drawing.ColorTranslator]::FromHtml('#1F5FA8'))
  $scale = $size * (1 - 2 * $inset) / 100
  $offset = $size * $inset
  $pts = for ($i = 0; $i -lt $shape.Count; $i += 2) {
    New-Object System.Drawing.PointF ([float]($offset + $shape[$i] * $scale)), ([float]($offset + $shape[$i + 1] * $scale))
  }
  $g.FillPolygon([System.Drawing.Brushes]::White, [System.Drawing.PointF[]]$pts)
  $g.Dispose()
  $bmp.Save((Join-Path $out $name), [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}

New-Icon 180 'apple-touch-icon.png' 0.16
New-Icon 192 'icon-192.png' 0.16
New-Icon 512 'icon-512.png' 0.16
Get-ChildItem $out | Select-Object Name, Length
