#requires -Version 5.1
<#
.SYNOPSIS
  在项目内 .tooling/ 安装「拾略」Android 构建工具链（不向 C:\Users 等外部目录写缓存）。

.DESCRIPTION
  安装内容：
    .tooling/gradle/gradle-8.7/                 Gradle 8.7（腾讯云镜像下载）
    .tooling/android-sdk/cmdline-tools/latest/ Android command-line tools 11076708
    .tooling/android-sdk/platforms/android-34/ Android 14 平台
    .tooling/android-sdk/build-tools/34.0.0/    aapt / aapt2 / apksigner / zipalign
    .tooling/android-sdk/platform-tools/        adb（真机安装时可选用）
    .tooling/downloads/                         下载的原始 zip 包
    .tooling/gradle-home/, .tooling/android-user/, .tooling/home/, .tooling/tmp/  各类缓存/临时目录

  只用本机已有 JDK 17（默认 %LOCALAPPDATA%\Programs\Microsoft\jdk-17.0.15.6-hotspot，
  可用 -JdkHome 或 JAVA_HOME 覆盖），不下载 JDK。

  脚本可重复运行：已安装的部分会跳过。通常不需要直接运行它：scripts/android/build.ps1 发现工具链缺失时会自动调用。

.EXAMPLE
  pwsh -File scripts/android/setup-toolchain.ps1
#>
[CmdletBinding()]
param(
    [string]$JdkHome = ''
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false) } catch { }

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectRoot = (Resolve-Path -LiteralPath (Join-Path $scriptDir '..\..')).Path
$toolingDir = Join-Path $projectRoot '.tooling'
$downloadsDir = Join-Path $toolingDir 'downloads'
$sdkDir = Join-Path $toolingDir 'android-sdk'
$gradleDir = Join-Path $toolingDir 'gradle'
$gradleUserHome = Join-Path $toolingDir 'gradle-home'
$androidUserHome = Join-Path $toolingDir 'android-user'
$homeDir = Join-Path $toolingDir 'home'
$tempDir = Join-Path $toolingDir 'tmp'

$gradleUrl = 'https://mirrors.cloud.tencent.com/gradle/gradle-8.7-bin.zip'
$cmdlineUrl = 'https://dl.google.com/android/repository/commandlinetools-win-11076708_latest.zip'
$gradleZip = Join-Path $downloadsDir 'gradle-8.7-bin.zip'
$cmdlineZip = Join-Path $downloadsDir 'commandlinetools-win-11076708_latest.zip'
$gradleBat = Join-Path $gradleDir 'gradle-8.7\bin\gradle.bat'
$sdkManager = Join-Path $sdkDir 'cmdline-tools\latest\bin\sdkmanager.bat'
$buildToolsDir = Join-Path $sdkDir 'build-tools\34.0.0'
$platformJar = Join-Path $sdkDir 'platforms\android-34\android.jar'

foreach ($dir in @($toolingDir, $downloadsDir, $sdkDir, $gradleDir, $gradleUserHome, $androidUserHome, $homeDir, $tempDir)) {
    if (-not (Test-Path -LiteralPath $dir)) {
        New-Item -ItemType Directory -Force -Path $dir | Out-Null
    }
}

function Assert-InTooling {
    param([string]$Path)
    $full = [System.IO.Path]::GetFullPath($Path)
    if (-not $full.StartsWith($toolingDir + [System.IO.Path]::DirectorySeparatorChar, [System.StringComparison]::OrdinalIgnoreCase)) {
        throw "拒绝操作 .tooling 之外的路径: $full"
    }
}

function Get-RemoteFile {
    param([string]$Url, [string]$Destination)
    if ((Test-Path -LiteralPath $Destination) -and ((Get-Item -LiteralPath $Destination).Length -gt 0)) {
        Write-Host "[download] 已存在，跳过: $Destination"
        return
    }
    $partial = "$Destination.part"
    Write-Host "[download] $Url"
    $curl = Get-Command curl.exe -ErrorAction SilentlyContinue
    if ($curl) {
        & $curl.Source -L --fail --retry 8 --retry-delay 5 --retry-all-errors -C - -o $partial $Url
        if ($LASTEXITCODE -ne 0) { throw "下载失败 (curl exit $LASTEXITCODE): $Url" }
    } else {
        Invoke-WebRequest -Uri $Url -OutFile $partial -UseBasicParsing
    }
    if (-not (Test-Path -LiteralPath $partial)) { throw "下载失败，未得到文件: $Url" }
    Move-Item -LiteralPath $partial -Destination $Destination -Force
}

function Expand-ZipSafely {
    param([string]$ZipPath, [string]$Destination)
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    if (-not (Test-Path -LiteralPath $Destination)) {
        New-Item -ItemType Directory -Force -Path $Destination | Out-Null
    }
    [System.IO.Compression.ZipFile]::ExtractToDirectory($ZipPath, $Destination)
}

# ---------------------------------------------------------------------------------------------
# 1. 定位已有 JDK 17（不下载 JDK）
# ---------------------------------------------------------------------------------------------
$jdkCandidates = @()
if ($JdkHome) { $jdkCandidates += $JdkHome }
if ($env:JAVA_HOME) { $jdkCandidates += $env:JAVA_HOME }
if ($env:LOCALAPPDATA) { $jdkCandidates += (Join-Path $env:LOCALAPPDATA 'Programs\Microsoft\jdk-17.0.15.6-hotspot') }

$resolvedJdk = $null
foreach ($candidate in $jdkCandidates) {
    if ($candidate -and (Test-Path -LiteralPath (Join-Path $candidate 'bin\java.exe'))) {
        $resolvedJdk = (Resolve-Path -LiteralPath $candidate).Path
        break
    }
}
if (-not $resolvedJdk) {
    throw '找不到 JDK 17。请用 -JdkHome 指定 JDK 17 目录，或设置 JAVA_HOME。'
}
$javaVersion = (& (Join-Path $resolvedJdk 'bin\java.exe') -version 2>&1 | Out-String)
if ($javaVersion -notmatch 'version "(\d+)') { throw "无法识别 JDK 版本: $javaVersion" }
if ([int]$Matches[1] -lt 17) { throw "需要 JDK 17 或更高，当前为 $($Matches[1])：$resolvedJdk" }

# ---------------------------------------------------------------------------------------------
# 2. 所有缓存/临时目录固定在项目内
# ---------------------------------------------------------------------------------------------
$env:JAVA_HOME = $resolvedJdk
$env:ANDROID_HOME = $sdkDir
$env:ANDROID_SDK_ROOT = $sdkDir
$env:ANDROID_USER_HOME = $androidUserHome
# 注意：不要再同时设置已弃用的 ANDROID_PREFS_ROOT；AGP 8.5 会判定两个变量冲突并直接失败。
$env:GRADLE_USER_HOME = $gradleUserHome
$env:TEMP = $tempDir
$env:TMP = $tempDir
$env:GRADLE_OPTS = "-Duser.home=$homeDir -Djava.io.tmpdir=$tempDir -Dfile.encoding=UTF-8"

Write-Host "项目根        : $projectRoot"
Write-Host "JDK           : $resolvedJdk"
Write-Host "Android SDK   : $sdkDir"
Write-Host "GRADLE_USER_HOME: $gradleUserHome"

# ---------------------------------------------------------------------------------------------
# 3. Gradle 8.7
# ---------------------------------------------------------------------------------------------
if (-not (Test-Path -LiteralPath $gradleBat)) {
    Get-RemoteFile -Url $gradleUrl -Destination $gradleZip
    $partialDir = Join-Path $gradleDir 'gradle-8.7'
    if (Test-Path -LiteralPath $partialDir) {
        Assert-InTooling $partialDir
        Remove-Item -LiteralPath $partialDir -Recurse -Force
    }
    Write-Host '[gradle] 解压 Gradle 8.7 ...'
    Expand-ZipSafely -ZipPath $gradleZip -Destination $gradleDir
}
if (-not (Test-Path -LiteralPath $gradleBat)) { throw 'Gradle 8.7 解压后仍未找到 gradle.bat' }
Write-Host '[gradle] OK'

# ---------------------------------------------------------------------------------------------
# 4. Android command-line tools
# ---------------------------------------------------------------------------------------------
if (-not (Test-Path -LiteralPath $sdkManager)) {
    Get-RemoteFile -Url $cmdlineUrl -Destination $cmdlineZip
    $stage = Join-Path $downloadsDir 'cmdline-stage'
    if (Test-Path -LiteralPath $stage) {
        Assert-InTooling $stage
        Remove-Item -LiteralPath $stage -Recurse -Force
    }
    New-Item -ItemType Directory -Force -Path $stage | Out-Null
    Write-Host '[sdk] 解压 command-line tools ...'
    Expand-ZipSafely -ZipPath $cmdlineZip -Destination $stage
    $extracted = Join-Path $stage 'cmdline-tools'
    if (-not (Test-Path -LiteralPath $extracted)) { throw 'commandlinetools zip 结构与预期不符（缺少 cmdline-tools/）' }
    $target = Join-Path $sdkDir 'cmdline-tools\latest'
    if (Test-Path -LiteralPath $target) {
        Assert-InTooling $target
        Remove-Item -LiteralPath $target -Recurse -Force
    }
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $target) | Out-Null
    Move-Item -LiteralPath $extracted -Destination $target
    Assert-InTooling $stage
    Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue
}
if (-not (Test-Path -LiteralPath $sdkManager)) { throw '未找到 sdkmanager.bat' }
Write-Host '[sdk] command-line tools OK'

# ---------------------------------------------------------------------------------------------
# 5. 接受许可并安装 platform 34 / build-tools 34.0.0 / platform-tools
# ---------------------------------------------------------------------------------------------
Write-Host '[sdk] 接受 SDK 许可 ...'
$yes = ((1..80 | ForEach-Object { 'y' }) -join "`n") + "`n"
$yes | & $sdkManager "--sdk_root=$sdkDir" --licenses | Select-Object -Last 3 | Out-Host
if ($LASTEXITCODE -ne 0) { throw "接受 Android SDK 许可失败（exit $LASTEXITCODE）" }

$packages = @('platforms;android-34', 'build-tools;34.0.0', 'platform-tools')
$installed = (Test-Path -LiteralPath $platformJar) -and (Test-Path -LiteralPath (Join-Path $buildToolsDir 'aapt.exe'))
if (-not $installed) {
    for ($attempt = 1; $attempt -le 3 -and -not $installed; $attempt++) {
        Write-Host "[sdk] 安装组件（第 $attempt 次）: $($packages -join ', ')"
        & $sdkManager "--sdk_root=$sdkDir" --install @packages | Select-Object -Last 6 | Out-Host
        $installed = ($LASTEXITCODE -eq 0) -and (Test-Path -LiteralPath $platformJar) -and (Test-Path -LiteralPath (Join-Path $buildToolsDir 'aapt.exe'))
        if (-not $installed -and $attempt -lt 3) { Start-Sleep -Seconds 5 }
    }
}
if (-not $installed) { throw 'Android SDK 组件安装失败；请检查网络后重试 setup-toolchain.ps1。' }

foreach ($tool in @('aapt.exe', 'aapt2.exe', 'apksigner.bat', 'zipalign.exe')) {
    if (-not (Test-Path -LiteralPath (Join-Path $buildToolsDir $tool))) { throw "缺少 build-tools 文件: $tool" }
}
Write-Host '[sdk] platform 34 / build-tools 34.0.0 OK'
Write-Host ''
Write-Host '工具链安装完成（全部位于项目 .tooling/ 内）。接下来运行 scripts/android/build.ps1。'
