# Generates Shipyard app icons (white anchor on brand purple) for Android, iOS and the PWA.
# Usage: powershell -ExecutionPolicy Bypass -File scripts/make-icons.ps1
Add-Type -AssemblyName System.Drawing
$root = Split-Path -Parent $PSScriptRoot
$purple = [System.Drawing.ColorTranslator]::FromHtml('#7C5CFF')
$dark = [System.Drawing.ColorTranslator]::FromHtml('#0B0F14')

function New-Icon([string]$path, [int]$size, [string]$mode) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'
  $g.TextRenderingHint = 'AntiAliasGridFit'
  $g.Clear([System.Drawing.Color]::Transparent)
  $glyphScale = 0.55
  switch ($mode) {
    'full' { $g.Clear($purple) }                                   # square, store/iOS icon
    'round' {                                                       # PWA maskable-friendly
      $g.Clear($purple)
    }
    'splash' { $g.Clear([System.Drawing.Color]::Transparent); $glyphScale = 0.6 }
    'foreground' { $glyphScale = 0.36 }                             # Android adaptive: keep inside safe zone
    'mono' { $glyphScale = 0.36 }
    'background' { $g.Clear($purple) }
    'favicon' { $g.Clear($purple); $glyphScale = 0.7 }
  }
  if ($mode -ne 'background') {
    $color = if ($mode -eq 'splash') { $purple } else { [System.Drawing.Color]::White }
    $brush = New-Object System.Drawing.SolidBrush $color
    $font = New-Object System.Drawing.Font 'Segoe UI Symbol', ([float]($size * $glyphScale)), ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
    $fmt = New-Object System.Drawing.StringFormat
    $fmt.Alignment = 'Center'; $fmt.LineAlignment = 'Center'
    $rect = New-Object System.Drawing.RectangleF 0, ([float]($size * 0.02)), $size, $size
    $g.DrawString([string][char]0x2693, $font, $brush, $rect, $fmt)
  }
  $g.Dispose()
  $dir = Split-Path -Parent $path
  if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force $dir | Out-Null }
  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}

New-Icon "$root\assets\icon.png" 1024 'full'
New-Icon "$root\assets\splash-icon.png" 1024 'splash'
New-Icon "$root\assets\android-icon-foreground.png" 1024 'foreground'
New-Icon "$root\assets\android-icon-monochrome.png" 1024 'mono'
New-Icon "$root\assets\android-icon-background.png" 1024 'background'
New-Icon "$root\assets\favicon.png" 64 'favicon'
New-Icon "$root\public\icons\icon-192.png" 192 'round'
New-Icon "$root\public\icons\icon-512.png" 512 'round'
New-Icon "$root\public\icons\apple-touch-icon.png" 180 'full'
Write-Output 'icons written'
