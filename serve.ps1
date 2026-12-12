param(
  [int]$Port = 8088,
  [string]$Root = $PSScriptRoot
)

$listener = New-Object System.Net.HttpListener
$prefix = "http://localhost:$Port/"
$listener.Prefixes.Add($prefix)
$listener.Start()
Write-Host "Serving $Root at $prefix"

$mimeTypes = @{
  ".html" = "text/html; charset=utf-8"
  ".css"  = "text/css; charset=utf-8"
  ".js"   = "application/javascript; charset=utf-8"
  ".json" = "application/json; charset=utf-8"
  ".png"  = "image/png"
  ".jpg"  = "image/jpeg"
  ".svg"  = "image/svg+xml"
  ".ico"  = "image/x-icon"
  ".glb"  = "model/gltf-binary"
  ".gltf" = "model/gltf+json"
  ".bin"  = "application/octet-stream"
}

$layoutFile = Join-Path $Root "layout.json"

try {
  while ($listener.IsListening) {
    $context = $listener.GetContext()
    $req = $context.Request
    $res = $context.Response
    $reqPath = $req.Url.AbsolutePath.TrimStart('/')

    if ($reqPath -eq "api/save-layout" -and $req.HttpMethod -eq "POST") {
      $reader = New-Object System.IO.StreamReader($req.InputStream, [System.Text.Encoding]::UTF8)
      $body = $reader.ReadToEnd()
      $reader.Close()
      [System.IO.File]::WriteAllText($layoutFile, $body, [System.Text.Encoding]::UTF8)
      $okBytes = [System.Text.Encoding]::UTF8.GetBytes('{"ok":true}')
      $res.ContentType = "application/json; charset=utf-8"
      $res.ContentLength64 = $okBytes.Length
      $res.OutputStream.Write($okBytes, 0, $okBytes.Length)
      $res.OutputStream.Close()
      continue
    }

    if ($reqPath -eq "api/layout" -and $req.HttpMethod -eq "GET") {
      if (Test-Path $layoutFile) {
        $bytes = [System.IO.File]::ReadAllBytes($layoutFile)
      } else {
        $bytes = [System.Text.Encoding]::UTF8.GetBytes('{"zones":[]}')
      }
      $res.ContentType = "application/json; charset=utf-8"
      $res.ContentLength64 = $bytes.Length
      $res.OutputStream.Write($bytes, 0, $bytes.Length)
      $res.OutputStream.Close()
      continue
    }

    if ($reqPath -eq "api/office-models" -and $req.HttpMethod -eq "GET") {
      $modelsDir = Join-Path $Root "office3d\models"
      $files = @()
      if (Test-Path $modelsDir) {
        $files = @(Get-ChildItem -Path $modelsDir -Filter "*.glb" -File | ForEach-Object { $_.Name })
      }
      $json = if ($files.Count -eq 0) { "[]" } else { "[" + (($files | ForEach-Object { '"' + ($_ -replace '"','\"') + '"' }) -join ",") + "]" }
      $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
      $res.ContentType = "application/json; charset=utf-8"
      $res.ContentLength64 = $bytes.Length
      $res.OutputStream.Write($bytes, 0, $bytes.Length)
      $res.OutputStream.Close()
      continue
    }

    if ([string]::IsNullOrEmpty($reqPath)) { $reqPath = "index.html" }
    $filePath = Join-Path $Root ($reqPath -replace '/', '\')

    if ((Test-Path $filePath) -and -not (Get-Item $filePath).PSIsContainer) {
      $ext = [System.IO.Path]::GetExtension($filePath).ToLower()
      $contentType = if ($mimeTypes.ContainsKey($ext)) { $mimeTypes[$ext] } else { "application/octet-stream" }
      $bytes = [System.IO.File]::ReadAllBytes($filePath)
      $res.ContentType = $contentType
      $res.ContentLength64 = $bytes.Length
      $res.OutputStream.Write($bytes, 0, $bytes.Length)
    } else {
      $res.StatusCode = 404
      $msg = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found")
      $res.OutputStream.Write($msg, 0, $msg.Length)
    }
    $res.OutputStream.Close()
  }
} finally {
  $listener.Stop()
}
