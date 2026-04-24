$ErrorActionPreference = 'Stop'

$projectRoot = $PSScriptRoot
$zipName = 'timesync-leave-andressa-silva.zip'
$zipPath = Join-Path $projectRoot $zipName
$stagingPath = Join-Path $projectRoot '.submission-staging'

$excludedDirectoryNames = @('node_modules', 'dist', 'coverage')
$excludedFileNames = @('.env', 'dev.db', 'test.db', '.DS_Store')
$excludedFilePatterns = @('*.db', 'npm-debug.log*', 'yarn-debug.log*', 'yarn-error.log*')

$itemsToInclude = @(
  'src',
  'test',
  'prisma',
  'README.md',
  'TRD.md',
  'TEST_COVERAGE.md',
  'SUBMISSION_CHECKLIST.md',
  '.env.example',
  'package.json',
  'package-lock.json',
  '.gitignore'
)

function Test-IsExcludedFile {
  param(
    [Parameter(Mandatory = $true)]
    [System.IO.FileInfo]$File
  )

  if ($excludedFileNames -contains $File.Name) {
    return $true
  }

  foreach ($pattern in $excludedFilePatterns) {
    if ($File.Name -like $pattern) {
      return $true
    }
  }

  return $false
}

function Copy-FilteredItem {
  param(
    [Parameter(Mandatory = $true)]
    [string]$SourcePath,
    [Parameter(Mandatory = $true)]
    [string]$DestinationPath
  )

  if (-not (Test-Path -LiteralPath $SourcePath)) {
    return
  }

  $item = Get-Item -LiteralPath $SourcePath -Force

  if ($item.PSIsContainer) {
    if ($excludedDirectoryNames -contains $item.Name) {
      return
    }

    if (-not (Test-Path -LiteralPath $DestinationPath)) {
      New-Item -ItemType Directory -Path $DestinationPath | Out-Null
    }

    foreach ($child in Get-ChildItem -LiteralPath $item.FullName -Force) {
      $childDestination = Join-Path $DestinationPath $child.Name
      Copy-FilteredItem -SourcePath $child.FullName -DestinationPath $childDestination
    }

    return
  }

  if (Test-IsExcludedFile -File $item) {
    return
  }

  $parentDirectory = Split-Path -Parent $DestinationPath

  if ($parentDirectory -and -not (Test-Path -LiteralPath $parentDirectory)) {
    New-Item -ItemType Directory -Path $parentDirectory | Out-Null
  }

  Copy-Item -LiteralPath $item.FullName -Destination $DestinationPath -Force
}

if (Test-Path -LiteralPath $zipPath) {
  Remove-Item -LiteralPath $zipPath -Force
}

if (Test-Path -LiteralPath $stagingPath) {
  Remove-Item -LiteralPath $stagingPath -Recurse -Force
}

New-Item -ItemType Directory -Path $stagingPath | Out-Null

foreach ($itemName in $itemsToInclude) {
  $sourcePath = Join-Path $projectRoot $itemName
  $destinationPath = Join-Path $stagingPath $itemName
  Copy-FilteredItem -SourcePath $sourcePath -DestinationPath $destinationPath
}

Compress-Archive -Path (Join-Path $stagingPath '*') -DestinationPath $zipPath -Force

$zipItem = Get-Item -LiteralPath $zipPath
$zipSizeMb = [math]::Round($zipItem.Length / 1MB, 2)

Write-Host "Zip created at: $($zipItem.FullName)"
Write-Host "Zip size: $zipSizeMb MB"

if ($zipItem.Length -gt 50MB) {
  Write-Warning "Zip is over 50MB."
}

Remove-Item -LiteralPath $stagingPath -Recurse -Force
