# Caption Styler build script (Windows)
# Usage (PowerShell):  .\build.ps1 -SdkPath "C:\AE_SDK"
# -SdkPath = the folder that contains "Examples" from the After Effects SDK zip.
param([Parameter(Mandatory=$true)][string]$SdkPath)
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path

$skeleton = Get-ChildItem -Path (Join-Path $SdkPath "Examples") -Recurse -Directory -Filter "Skeleton" | Select-Object -First 1
if (-not $skeleton) { throw "Skeleton sample not found under $SdkPath\Examples" }

# Copy next to Skeleton so the project's relative header paths still work
$proj = Join-Path $skeleton.Parent.FullName "CaptionStyler"
if (Test-Path $proj) { Remove-Item $proj -Recurse -Force }
Copy-Item $skeleton.FullName $proj -Recurse

# Swap in our sources while keeping the file names the project expects
Copy-Item (Join-Path $here "CaptionStyler.h")   (Join-Path $proj "CaptionStyler.h")
Copy-Item (Join-Path $here "CaptionStyler.cpp") (Join-Path $proj "Skeleton.cpp") -Force
Set-Content (Join-Path $proj "Skeleton.h") '#include "CaptionStyler.h"'
Set-Content (Join-Path $proj "Skeleton_Strings.cpp") '// not used'
Copy-Item (Join-Path $here "CaptionStylerPiPL.r") (Join-Path $proj "SkeletonPiPL.r") -Force

# Find MSBuild
$vswhere = "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe"
$msbuild = & $vswhere -latest -requires Microsoft.Component.MSBuild -find "MSBuild\**\Bin\MSBuild.exe" | Select-Object -First 1
if (-not $msbuild) { throw "MSBuild not found. Install Visual Studio with 'Desktop development with C++'." }

$out = Join-Path $here "build"
New-Item -ItemType Directory -Force $out | Out-Null
$env:AE_PLUGIN_BUILD_DIR = $out
# SDK headers contain non-ASCII chars; on Japanese Windows (CP932) that is warning C4819, fatal under /WX
$env:CL = "/utf-8"

$sln = Get-ChildItem (Join-Path $proj "Win") -Filter *.sln | Select-Object -First 1
$extra = @()
if ($env:CS_TOOLSET) { $extra += "/p:PlatformToolset=$($env:CS_TOOLSET)" }   # e.g. v145 for VS 2026
& $msbuild $sln.FullName /p:Configuration=Release /p:Platform=x64 /m @extra
if ($LASTEXITCODE -ne 0) { throw "Build failed" }

$aex = Get-ChildItem $out, $proj -Recurse -Filter *.aex | Sort-Object LastWriteTime -Descending | Select-Object -First 1
if (-not $aex) { throw "Build finished but no .aex was found" }
$dest = Join-Path $out "CaptionStyler.aex"
Copy-Item $aex.FullName $dest -Force
Write-Host ""
Write-Host "OK: $dest"
Write-Host "Copy it to: C:\Program Files\Adobe\Common\Plug-ins\7.0\MediaCore\  (admin rights needed), then restart After Effects."
