param([switch]$Apply)
$ErrorActionPreference = 'Stop'
$projectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$testRoot = [IO.Path]::GetFullPath((Join-Path $projectRoot 'tests'))
$testPrefix = $testRoot + [IO.Path]::DirectorySeparatorChar
$tracked = @(git -C $projectRoot ls-files)
if ($LASTEXITCODE -ne 0) { throw 'Cannot verify tracked files. No files were removed.' }
$candidates = @(Get-ChildItem -LiteralPath $testRoot -Force | Where-Object {
    if ($_.PSIsContainer) {
        $_.Name -match '^\.(contract-center-edge-[0-9]+|interest-browser-[A-Za-z0-9]+)$'
    } else {
        $_.Name -match '^\.(contract-center-|financial-|interest-).+\.(png|pdf|docx|xlsx|log)$'
    }
})
$removed = 0
$skipped = 0
foreach ($item in $candidates) {
    $absolute = [IO.Path]::GetFullPath($item.FullName)
    if (-not $absolute.StartsWith($testPrefix, [StringComparison]::OrdinalIgnoreCase)) { throw 'Unsafe cleanup path' }
    $relative = 'tests/' + $item.Name
    if (@($tracked | Where-Object { $_ -eq $relative -or $_.StartsWith($relative + '/') }).Count -gt 0) {
        Write-Warning "Kept tracked item: $relative"
        $skipped++
        continue
    }
    # Never follow a junction/symlink out of the generated test directory.
    $linked = ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0
    if ($item.PSIsContainer -and -not $linked) {
        $linked = @(Get-ChildItem -LiteralPath $absolute -Force -Recurse | Where-Object {
            ($_.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0
        }).Count -gt 0
    }
    if ($linked) { Write-Warning "Kept linked item: $relative"; $skipped++; continue }
    if (-not $Apply) { Write-Output "Would remove: $relative"; continue }
    try {
        if ($item.PSIsContainer) { Remove-Item -LiteralPath $absolute -Recurse -Force }
        else { Remove-Item -LiteralPath $absolute -Force }
        $removed++
        Write-Output "Removed: $relative"
    } catch {
        Write-Warning "Kept busy/inaccessible item: $relative"
        $skipped++
    }
}
Write-Output "Candidates: $($candidates.Count); removed: $removed; skipped: $skipped; apply: $Apply"
if ($skipped -gt 0 -and $Apply) { exit 1 }
