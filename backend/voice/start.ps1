param([switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
$config = Get-Content -Raw -Encoding UTF8 -LiteralPath (Join-Path $PSScriptRoot 'service.json') | ConvertFrom-Json
$base = "http://127.0.0.1:$($config.port)"
$unitName = $config.unit

function Get-VoiceStatus {
    try {
        Invoke-RestMethod -Uri "$base/api/voice/status" -TimeoutSec 2
    } catch {
        return $null
    }
}

$status = Get-VoiceStatus
if ($null -eq $status) {
    $localScript = (& wsl.exe -d Ubuntu --cd $PSScriptRoot -- wslpath -a server.py)
    if ($LASTEXITCODE -ne 0 -or -not $localScript) { throw 'Could not locate server.py in WSL Ubuntu.' }
    & wsl.exe -d Ubuntu -- systemctl --user is-active --quiet $unitName
    if ($LASTEXITCODE -ne 0) {
        # Keep a WSL client attached while the service runs, including when the
        # browser and the launcher console have both been closed.
        $quotedScript = '"' + $localScript.Trim() + '"'
        $wslArgs = @('-d', 'Ubuntu', '--', 'systemd-run', '--user', '--wait', '--collect',
                     "--unit=$unitName", '--', ('"' + $config.indexTtsRoot + '/.venv/bin/python"'), '-u', $quotedScript)
        Start-Process -FilePath 'wsl.exe' -ArgumentList $wslArgs -WindowStyle Hidden
    }
    for ($attempt = 0; $attempt -lt 30 -and $null -eq $status; $attempt++) {
        Start-Sleep -Milliseconds 300
        $status = Get-VoiceStatus
    }
}
if ($null -eq $status -or $status.service -ne 'xiaozhi-local-voice' -or $status.state -eq 'error') {
    throw "Voice service unavailable. Check: wsl -d Ubuntu -- journalctl --user -u $unitName -n 40"
}
Write-Output "Xiao Zhi ($($status.state)): $base/"
if (-not $NoBrowser) { Start-Process "$base/" }
