$ErrorActionPreference = "Stop"

$baseUrl = "https://grupo-miranda.sfo3.digitaloceanspaces.com"
$outFile = Join-Path $PSScriptRoot "lista.xml"
$tempFile = Join-Path $PSScriptRoot "lista.tmp.xml"
$stopwatch = [System.Diagnostics.Stopwatch]::StartNew()

Add-Type -AssemblyName System.Net.Http

$handler = [System.Net.Http.HttpClientHandler]::new()
$handler.AutomaticDecompression = [System.Net.DecompressionMethods]::GZip -bor [System.Net.DecompressionMethods]::Deflate
$client = [System.Net.Http.HttpClient]::new($handler)
$client.Timeout = [TimeSpan]::FromMinutes(5)
$client.DefaultRequestHeaders.UserAgent.ParseAdd("GrupoMirandaLista/2.0")

$utf8SemBom = [System.Text.UTF8Encoding]::new($false)
$writer = [System.IO.StreamWriter]::new($tempFile, $false, $utf8SemBom, 65536)

$token = $null
$page = 1
$totalImages = 0

try {
    Write-Host "Atualizando lista de imagens..." -ForegroundColor Cyan
    $writer.WriteLine("<ListBucketResult>")

    do {
        $url = "$baseUrl/?list-type=2&max-keys=1000"
        if ($token) {
            $url += "&continuation-token=$([Uri]::EscapeDataString($token))"
        }

        $responseText = $client.GetStringAsync($url).GetAwaiter().GetResult()
        [xml]$xml = $responseText

        foreach ($content in $xml.ListBucketResult.Contents) {
            $rawKey = [string]$content.Key
            if ($rawKey -notmatch "\.(jpg|jpeg|png|webp|gif)$") {
                continue
            }

            $key = [System.Security.SecurityElement]::Escape($rawKey)
            $lastModified = [System.Security.SecurityElement]::Escape([string]$content.LastModified)
            $writer.WriteLine("  <Contents><Key>$key</Key><LastModified>$lastModified</LastModified></Contents>")
            $totalImages++
        }

        $writer.Flush()
        $token = [string]$xml.ListBucketResult.NextContinuationToken
        $isTruncated = [string]$xml.ListBucketResult.IsTruncated -eq "true"

        Write-Progress -Activity "Atualizando lista.xml" -Status "Página $page processada - $totalImages imagens" -PercentComplete -1
        Write-Host ("Pagina {0}: {1} imagens processadas" -f $page, $totalImages)
        $page++
    } while ($isTruncated -and $token)

    $writer.WriteLine("</ListBucketResult>")
    $writer.Flush()
    $writer.Close()

    Move-Item -LiteralPath $tempFile -Destination $outFile -Force
    Write-Progress -Activity "Atualizando lista.xml" -Completed
    $stopwatch.Stop()

    Write-Host ""
    Write-Host "lista.xml atualizada com sucesso!" -ForegroundColor Green
    Write-Host "Total de imagens: $totalImages"
    Write-Host "Arquivo atualizado: $outFile"
    Write-Host ("Tempo total: {0:mm\:ss}" -f $stopwatch.Elapsed)
}
catch {
    if ($writer) {
        $writer.Close()
    }
    if (Test-Path -LiteralPath $tempFile) {
        Remove-Item -LiteralPath $tempFile -Force
    }
    Write-Host ""
    Write-Host "Erro ao atualizar a lista: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
finally {
    if ($client) {
        $client.Dispose()
    }
    if ($handler) {
        $handler.Dispose()
    }
}
