# Installs the Vulkan SDK that the `vulkan` feature of the desktop app needs to
# build on Windows, and sets VULKAN_SDK for the next steps of a GitHub job.
# The files are only copied: no registry entry, no change to PATH.
# To update: change the version, and take the SHA-256 from the page of that
# version on https://vulkan.lunarg.com/sdk/home#windows.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$version = '1.4.370.0'
$sha256 = '05b984f7279c82b5e4cee9db326ade1f759230fa07a37f5f1f486f158f3a4102'
$sdk = "C:\VulkanSDK\$version"
if (-not (Test-Path -LiteralPath "$sdk\Bin\glslc.exe")) {
    $installer = Join-Path ([IO.Path]::GetTempPath()) "vulkansdk-$version.exe"
    & curl.exe -fL --retry 3 -o $installer "https://sdk.lunarg.com/sdk/download/$version/windows/vulkansdk-windows-X64-$version.exe"
    if ($LASTEXITCODE -ne 0) { throw 'The Vulkan SDK could not be downloaded.' }
    $actual = (Get-FileHash -LiteralPath $installer -Algorithm SHA256).Hash
    if ($actual -ne $sha256) { throw "The Vulkan SDK does not match its checksum: $actual" }
    $install = Start-Process -FilePath $installer -Wait -PassThru -ArgumentList `
        '--root', $sdk, '--accept-licenses', '--default-answer', '--confirm-command', 'install', 'copy_only=1'
    if ($install.ExitCode -ne 0) { throw "The Vulkan SDK installer failed ($($install.ExitCode))." }
    Remove-Item -LiteralPath $installer
}
foreach ($file in 'Bin\glslc.exe', 'Lib\vulkan-1.lib') {
    if (-not (Test-Path -LiteralPath "$sdk\$file")) { throw "The Vulkan SDK has no $file." }
}
if ($env:GITHUB_ENV) { "VULKAN_SDK=$sdk" | Out-File -FilePath $env:GITHUB_ENV -Append -Encoding utf8 }
Write-Output "Vulkan SDK: $sdk"
