param(
  [int]$Port = 8081,
  [int]$DebugPort = 9333,
  [int]$TimeoutSec = 60
)

# Runs tests/index.html in headless Chrome/Edge (driven over the DevTools protocol)
# and prints the result summary. Exit code 0 only when every test passed.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$browsers = @(
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
)
$browser = $browsers | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if (-not $browser) { Write-Host 'No Chrome/Edge found'; exit 2 }

function Wait-Http($url) {
  for ($i = 0; $i -lt 75; $i++) {
    try { return Invoke-RestMethod $url -TimeoutSec 2 } catch { $last = $_.Exception.Message; Start-Sleep -Milliseconds 200 }
  }
  throw "Not reachable: $url ($last)"
}

$script:msgId = 0
function Invoke-Cdp($ws, $method, $params) {
  $script:msgId++
  $id = $script:msgId
  $payload = @{ id = $id; method = $method; params = $params } | ConvertTo-Json -Depth 10 -Compress
  $bytes = [Text.Encoding]::UTF8.GetBytes($payload)
  $ws.SendAsync([ArraySegment[byte]]::new($bytes), 'Text', $true, [Threading.CancellationToken]::None).Wait()
  while ($true) {
    $sb = New-Object Text.StringBuilder
    do {
      $buf = New-Object byte[] 65536
      $seg = [ArraySegment[byte]]::new($buf)
      $res = $ws.ReceiveAsync($seg, [Threading.CancellationToken]::None).GetAwaiter().GetResult()
      [void]$sb.Append([Text.Encoding]::UTF8.GetString($buf, 0, $res.Count))
    } while (-not $res.EndOfMessage)
    $msg = $sb.ToString() | ConvertFrom-Json
    if ($msg.id -eq $id) { return $msg }
  }
}

$server = Start-Process powershell -PassThru -WindowStyle Hidden -ArgumentList @(
  '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ('"' + (Join-Path $root 'tools\serve.ps1') + '"'), '-Port', $Port
)
$profileDir = Join-Path $env:TEMP ("logbook-test-profile-" + [guid]::NewGuid())
$chrome = $null
$ws = $null
try {
  Wait-Http "http://localhost:$Port/tests/harness.js" | Out-Null
  $chrome = Start-Process $browser -PassThru -ArgumentList @(
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    "--user-data-dir=`"$profileDir`"", "--remote-debugging-port=$DebugPort", 'about:blank'
  )
  # DevTools listens on IPv4 only; "localhost" may resolve to ::1 first and stall.
  $targets = Wait-Http "http://127.0.0.1:$DebugPort/json/list"
  $page = @($targets | Where-Object { $_.type -eq 'page' })[0]
  $ws = New-Object Net.WebSockets.ClientWebSocket
  $ws.ConnectAsync([Uri]$page.webSocketDebuggerUrl, [Threading.CancellationToken]::None).Wait()

  Invoke-Cdp $ws 'Page.navigate' @{ url = "http://localhost:$Port/tests/" } | Out-Null
  $deadline = (Get-Date).AddSeconds($TimeoutSec)
  $summary = $null
  while ((Get-Date) -lt $deadline) {
    Start-Sleep -Milliseconds 400
    $r = Invoke-Cdp $ws 'Runtime.evaluate' @{
      expression = "(() => { const s = document.getElementById('summary'); return s && s.dataset.done === 'true' ? JSON.stringify({ text: s.textContent, fails: [...document.querySelectorAll('li.fail')].map(l => l.textContent) }) : null; })()"
      returnByValue = $true
    }
    if ($r.result.result.value) { $summary = $r.result.result.value | ConvertFrom-Json; break }
  }
  if (-not $summary) { Write-Host 'No RESULT line (tests did not finish)'; exit 1 }
  $summary.fails | ForEach-Object { Write-Host $_ }
  Write-Host $summary.text
  $m = [regex]::Match($summary.text, 'passed=(\d+) failed=(\d+)')
  if ($m.Success -and [int]$m.Groups[2].Value -eq 0 -and [int]$m.Groups[1].Value -gt 0) { exit 0 } else { exit 1 }
}
finally {
  if ($ws) { try { $ws.Dispose() } catch {} }
  if ($chrome) { Stop-Process -Id $chrome.Id -Force -ErrorAction SilentlyContinue }
  Stop-Process -Id $server.Id -Force -ErrorAction SilentlyContinue
  Start-Sleep -Milliseconds 300
  Remove-Item -Recurse -Force $profileDir -ErrorAction SilentlyContinue
}
