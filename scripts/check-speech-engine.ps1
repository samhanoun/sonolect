# Fails when whisper.cpp was compiled without optimization in the given build.
# Nothing else notices: the app works, only 10 to 15 times too slowly.
# See apps/desktop/src-tauri/cmake/msvc.cmake.
param([ValidateSet('release', 'debug')][string]$Profile = 'release')
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$build = Join-Path $root "apps/desktop/src-tauri/target/$Profile/build"
# whisper-rs-sys builds this configuration in a debug build of the app too.
$configuration = 'Release'
$clean = if ($Profile -eq 'release') { 'cargo clean --release -p whisper-rs-sys' } else { 'cargo clean -p whisper-rs-sys' }
# Not -Include: Windows PowerShell 5.1 ignores it next to -LiteralPath.
$projects = @(Get-ChildItem -LiteralPath $build -Recurse -File -Filter '*.vcxproj' |
        Where-Object { $_.Name -in 'ggml-cpu.vcxproj', 'ggml-base.vcxproj', 'whisper.vcxproj', 'parakeet.vcxproj' -and $_.FullName -match 'whisper-rs-sys' })
if ($projects.Count -lt 4) { throw "whisper.cpp's Visual Studio project files were not found in $build." }
foreach ($project in $projects) {
    [xml]$xml = Get-Content -LiteralPath $project.FullName -Raw
    $group = $xml.Project.ItemDefinitionGroup | Where-Object { $_.Condition -match "'$configuration\|" }
    $optimization = [string]$group.ClCompile.Optimization
    $definitions = ([string]$group.ClCompile.PreprocessorDefinitions) -split ';'
    if ($optimization -ne 'MaxSpeed' -or $definitions -notcontains 'NDEBUG') {
        throw "$($project.Name) is not optimized (Optimization='$optimization'). An old build may be in use: run '$clean' in apps/desktop/src-tauri and build again."
    }
    Write-Output "$($project.Name): optimized ($configuration)"
}
