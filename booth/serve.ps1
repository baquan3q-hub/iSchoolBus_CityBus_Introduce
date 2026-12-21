# City Bus booth launcher: serves 06_Web/app/dist on http://localhost:4174 (offline, no Node needed)
# and opens the laptop control window + the TV window in Microsoft Edge.
param(
  [int]$Port = 4174,
  [switch]$NoBrowser,
  [int]$TvX = 1920   # left edge of the TV screen when Windows "Extend" puts the TV to the right of the laptop
)
$ErrorActionPreference = 'Stop'
$root = Resolve-Path (Join-Path $PSScriptRoot '..\dist')
$mime = @{
  '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'; '.css' = 'text/css; charset=utf-8'
  '.json' = 'application/json'; '.svg' = 'image/svg+xml'; '.png' = 'image/png'; '.jpg' = 'image/jpeg'; '.jpeg' = 'image/jpeg'
  '.woff2' = 'font/woff2'; '.woff' = 'font/woff'; '.mp3' = 'audio/mpeg'; '.mp4' = 'video/mp4'; '.ico' = 'image/x-icon'
  '.glb' = 'model/gltf-binary'; '.wav' = 'audio/wav'; '.webp' = 'image/webp'; '.wasm' = 'application/wasm'
}
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Port/")
try { $listener.Start() } catch {
  Write-Host "Port $Port is busy. Close the other booth window (or restart the laptop) and try again." -ForegroundColor Red
  Read-Host 'Press Enter to close'; exit 1
}
Write-Host "City Bus booth is running at http://localhost:$Port  (keep this window open; close it to stop)" -ForegroundColor Green

# --autoplay-policy lets the TV play sound without a click. Edge reads flags only when it starts,
# so it applies when no Edge window is open; otherwise one click on the TV window turns sound on.
$edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") |
  Where-Object { Test-Path $_ } | Select-Object -First 1
if ($NoBrowser) { } elseif ($edge) {
  Start-Process $edge "--new-window --autoplay-policy=no-user-gesture-required --app=http://localhost:$Port/control.html"
  Start-Sleep -Milliseconds 800
  Start-Process $edge "--new-window --autoplay-policy=no-user-gesture-required --window-position=$TvX,0 --app=http://localhost:$Port/display.html"
} else {
  Start-Process "http://localhost:$Port/control.html"
  Start-Process "http://localhost:$Port/display.html"
}

while ($listener.IsListening) {
  $ctx = $listener.GetContext()
  $res = $ctx.Response
  try {
    $rel = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath).TrimStart('/')
    if ($rel -eq '') { $rel = 'index.html' }
    $path = [IO.Path]::GetFullPath((Join-Path $root $rel))
    if (-not $path.StartsWith($root.Path) -or -not (Test-Path $path -PathType Leaf)) {
      $res.StatusCode = 404
    } else {
      $ext = [IO.Path]::GetExtension($path).ToLower()
      $res.ContentType = if ($mime.ContainsKey($ext)) { $mime[$ext] } else { 'application/octet-stream' }
      $res.Headers.Add('Cache-Control', 'no-cache')
      $bytes = [IO.File]::ReadAllBytes($path)
      $res.ContentLength64 = $bytes.Length
      if ($ctx.Request.HttpMethod -ne 'HEAD') { $res.OutputStream.Write($bytes, 0, $bytes.Length) }
    }
  } catch { $res.StatusCode = 500 } finally { $res.Close() }
}
