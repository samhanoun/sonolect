param([switch]$Release)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
Push-Location $projectRoot
try {
    Push-Location (Join-Path $projectRoot 'apps/desktop')
    try {
        & node 'node_modules/vite/bin/vite.js' build
        if ($LASTEXITCODE -ne 0) { throw 'Frontend build failed.' }
    } finally { Pop-Location }
    if (Test-Path 'C:\Program Files\LLVM\bin\libclang.dll') { $env:LIBCLANG_PATH = 'C:\Program Files\LLVM\bin' }
    # Speech on the graphics card needs the Vulkan SDK: scripts/install-vulkan-sdk.ps1.
    $features = if ($env:VULKAN_SDK) { 'tauri/custom-protocol,vulkan' } else { 'tauri/custom-protocol' }
    $cargoArguments = @('build', '--locked', '--manifest-path', 'apps/desktop/src-tauri/Cargo.toml', '--features', $features)
    $profile = 'debug'
    if ($Release) { $cargoArguments += '--release'; $profile = 'release' }
    & cargo @cargoArguments
    if ($LASTEXITCODE -ne 0) { throw 'Native build failed.' }
    & (Join-Path $PSScriptRoot 'check-speech-engine.ps1') -Profile $profile
    $destination = Join-Path $projectRoot 'build/Sonolect Local'
    New-Item -ItemType Directory -Force -Path $destination | Out-Null
    Copy-Item -LiteralPath (Join-Path $projectRoot "apps/desktop/src-tauri/target/$profile/sonolect_desktop.exe") -Destination (Join-Path $destination 'Sonolect.exe')
    $modelPath = Join-Path $projectRoot 'local-test/ggml-base.bin'
    if (Test-Path -LiteralPath $modelPath) {
        $expectedHash = '60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe'
        if ((Get-FileHash -LiteralPath $modelPath -Algorithm SHA256).Hash.ToLowerInvariant() -ne $expectedHash) { throw 'Model checksum mismatch.' }
        New-Item -ItemType Directory -Force -Path (Join-Path $destination 'models') | Out-Null
        Copy-Item -LiteralPath $modelPath -Destination (Join-Path $destination 'models/ggml-base.bin')
    }
    Write-Output "Local desktop build: $destination"
} finally { Pop-Location }
