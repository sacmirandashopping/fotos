$ErrorActionPreference = "Stop"

$listaFile = Join-Path $PSScriptRoot "lista.xml"
$atualizador = Join-Path $PSScriptRoot "atualizar_lista.ps1"
$urlMiranda = "http://127.0.0.1:5500/miranda2/index.html"
$idadeMaximaHoras = 1

function Testar-ListaDesatualizada {
    if (-not (Test-Path -LiteralPath $listaFile)) {
        return $true
    }

    $idade = (Get-Date) - (Get-Item -LiteralPath $listaFile).LastWriteTime
    return $idade.TotalHours -ge $idadeMaximaHoras
}

Write-Host "Abrindo Grupo Miranda..." -ForegroundColor Cyan

if (Testar-ListaDesatualizada) {
    Write-Host "A lista tem mais de $idadeMaximaHoras hora ou ainda nao existe."
    Write-Host "Atualizando automaticamente..."
    & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $atualizador

    if ($LASTEXITCODE -ne 0) {
        Write-Host "Nao foi possivel atualizar. Abrindo a lista anterior." -ForegroundColor Yellow
    }
}
else {
    $ultimaAtualizacao = (Get-Item -LiteralPath $listaFile).LastWriteTime
    Write-Host "Lista recente. Ultima atualizacao: $ultimaAtualizacao" -ForegroundColor Green
}

Start-Process $urlMiranda

