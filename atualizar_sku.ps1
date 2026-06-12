param(
    [Parameter(Mandatory = $true)]
    [string[]]$Sku
)

$ErrorActionPreference = "Stop"

$baseUrl = "https://grupo-miranda.sfo3.digitaloceanspaces.com"
$outFile = Join-Path $PSScriptRoot "lista.xml"
$tempFile = Join-Path $PSScriptRoot "lista.tmp.xml"
$stopwatch = [System.Diagnostics.Stopwatch]::StartNew()
$imagePattern = "\.(jpg|jpeg|png|webp|gif)$"

if (-not (Test-Path -LiteralPath $outFile)) {
    Write-Host "A lista completa ainda nao existe. Executando atualizacao completa..." -ForegroundColor Yellow
    & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "atualizar_lista.ps1")
    exit $LASTEXITCODE
}

Add-Type -AssemblyName System.Net.Http
$handler = [System.Net.Http.HttpClientHandler]::new()
$handler.AutomaticDecompression = [System.Net.DecompressionMethods]::GZip -bor [System.Net.DecompressionMethods]::Deflate
$client = [System.Net.Http.HttpClient]::new($handler)
$client.Timeout = [TimeSpan]::FromMinutes(2)
$client.DefaultRequestHeaders.UserAgent.ParseAdd("GrupoMirandaListaRapida/1.0")

try {
    Write-Host "Carregando lista atual..." -ForegroundColor Cyan
    [xml]$currentXml = [System.IO.File]::ReadAllText($outFile)

    $items = [System.Collections.Generic.Dictionary[string,string]]::new([System.StringComparer]::Ordinal)
    foreach ($content in $currentXml.ListBucketResult.Contents) {
        $key = [string]$content.Key
        if ($key -match $imagePattern) {
            $items[$key] = [string]$content.LastModified
        }
    }

    $normalizedSkus = @(
        $Sku |
        ForEach-Object { $_ -split "," } |
        ForEach-Object { $_.Trim().Trim("/") } |
        Where-Object { $_ } |
        Select-Object -Unique
    )

    foreach ($currentSku in $normalizedSkus) {
        $prefix = "$currentSku/"
        Write-Host "Atualizando SKU: $currentSku" -ForegroundColor Cyan

        foreach ($existingKey in @($items.Keys)) {
            if ($existingKey.StartsWith($prefix, [System.StringComparison]::OrdinalIgnoreCase)) {
                [void]$items.Remove($existingKey)
            }
        }

        $token = $null
        $found = 0
        do {
            $url = "$baseUrl/?list-type=2&max-keys=1000&prefix=$([Uri]::EscapeDataString($prefix))"
            if ($token) {
                $url += "&continuation-token=$([Uri]::EscapeDataString($token))"
            }

            [xml]$xml = $client.GetStringAsync($url).GetAwaiter().GetResult()
            foreach ($content in $xml.ListBucketResult.Contents) {
                $key = [string]$content.Key
                if ($key -match $imagePattern) {
                    $items[$key] = [string]$content.LastModified
                    $found++
                }
            }

            $token = [string]$xml.ListBucketResult.NextContinuationToken
            $isTruncated = [string]$xml.ListBucketResult.IsTruncated -eq "true"
        } while ($isTruncated -and $token)

        Write-Host "SKU $currentSku atualizado com $found imagens." -ForegroundColor Green
    }

    $settings = [System.Xml.XmlWriterSettings]::new()
    $settings.Indent = $true
    $settings.Encoding = [System.Text.UTF8Encoding]::new($false)

    $writer = [System.Xml.XmlWriter]::Create($tempFile, $settings)
    $writer.WriteStartElement("ListBucketResult")
    foreach ($key in ($items.Keys | Sort-Object)) {
        $writer.WriteStartElement("Contents")
        $writer.WriteElementString("Key", $key)
        $writer.WriteElementString("LastModified", $items[$key])
        $writer.WriteEndElement()
    }
    $writer.WriteEndElement()
    $writer.Close()

    Move-Item -LiteralPath $tempFile -Destination $outFile -Force
    $stopwatch.Stop()

    Write-Host ""
    Write-Host "Atualizacao rapida concluida!" -ForegroundColor Green
    Write-Host "Total na lista: $($items.Count) imagens"
    Write-Host ("Tempo total: {0:mm\:ss\.fff}" -f $stopwatch.Elapsed)
}
catch {
    if (Test-Path -LiteralPath $tempFile) {
        Remove-Item -LiteralPath $tempFile -Force
    }
    Write-Host "Erro: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
finally {
    if ($client) { $client.Dispose() }
    if ($handler) { $handler.Dispose() }
}
