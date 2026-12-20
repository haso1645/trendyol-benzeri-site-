# SOFRA sunucusunu durdurur.
# Yalnizca SOFRA'ya ait node surecini kapatir: PID dosyasi, komut satirinda bu klasor + server.js,
# veya 3000/3443 portunu dinleyip SOFRA health yaniti veren node sureci.
$ErrorActionPreference = 'SilentlyContinue'
$root = Split-Path -Parent $PSScriptRoot
$stopped = New-Object System.Collections.Generic.List[int]

function Stop-SofraNode([int]$procId) {
  if ($procId -le 0) { return }
  if ($stopped.Contains($procId)) { return }
  $p = Get-CimInstance Win32_Process -Filter "ProcessId=$procId"
  if ($p -and $p.Name -ieq 'node.exe') {
    Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue
    $stopped.Add($procId)
  }
}

# 1) PID dosyasi (sunucu baslarken yazar)
$pidFile = Join-Path $root 'data\server.pid'
if (Test-Path $pidFile) {
  $txt = (Get-Content $pidFile -Raw)
  if ($txt -and $txt.Trim() -match '^\d+$') { Stop-SofraNode ([int]$txt.Trim()) }
  Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
}

# 2) Komut satirinda bu klasor (veya 'sofra') + server.js gecen node surecleri
Get-CimInstance Win32_Process -Filter "Name='node.exe'" | ForEach-Object {
  $cl = [string]$_.CommandLine
  if ($cl -match 'server\.js' -and ($cl.ToLower().Contains($root.ToLower()) -or $cl -like '*sofra*server.js*')) {
    Stop-SofraNode ([int]$_.ProcessId)
  }
}

# 3) 3000 / 3443 portunu dinleyen ve SOFRA health yaniti veren node sureci (farkli cwd ile baslatilmis olabilir)
foreach ($port in 3000, 3443) {
  $isSofra = $false
  try {
    $r = Invoke-RestMethod -Uri ("http://127.0.0.1:$port/api/health") -TimeoutSec 2
    if ($r -and $r.ok) { $isSofra = $true }
  } catch { $isSofra = $false }
  if ($isSofra) {
    $ownerPids = @()
    $conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    if ($conns) { $ownerPids = @($conns | ForEach-Object { [int]$_.OwningProcess }) }
    else { try { $ownerPids = @(netstat -ano | Select-String (':' + $port + '\s') | Select-String 'LISTENING' | ForEach-Object { [int]((($_ -replace '\s+', ' ').Trim().Split(' '))[-1]) }) } catch {} }
    foreach ($op in ($ownerPids | Select-Object -Unique)) { Stop-SofraNode $op }
  }
}

if ($stopped.Count -gt 0) { Write-Host ('SOFRA sunucusu durduruldu. (PID: ' + (($stopped | Select-Object -Unique) -join ', ') + ')') }
else { Write-Host 'Calisan SOFRA sunucusu yok.' }
Start-Sleep -Milliseconds 300
exit 0
