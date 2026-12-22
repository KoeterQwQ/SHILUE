#requires -Version 5.1
<#
.SYNOPSIS
  一键构建「拾略」Android debug APK，并校验产物。

.DESCRIPTION
  * 工具链全部放在项目内 .tooling/：Gradle 8.7、Android SDK（platform 34 / build-tools 34.0.0 / platform-tools）、
    GRADLE_USER_HOME、ANDROID_USER_HOME、临时目录。不向 C:\Users 等外部目录写缓存。
  * 只使用本机已有的 JDK 17（默认 %LOCALAPPDATA%\Programs\Microsoft\jdk-17.0.15.6-hotspot，
    可用 -JdkHome 或 JAVA_HOME 覆盖），不下载 JDK。
  * 网页资源：项目根 app/ 有 index.html 时直接作为 assets 源目录打包；否则用 android/app/placeholder-assets 占位。
    （由 android/app/build.gradle 判断；本脚本再次校验 APK 内 assets 与源目录逐文件 SHA256 一致。）
  * 输出：dist/拾略-v1.9.1-debug.apk（+ .sha256、build-info.txt）。
  * 校验：aapt2 dump badging、apksigner verify、zipalign -c、APK 内 assets 与源目录逐文件比对。
    （旧 aapt.exe 打不开含中文的路径，因此用 build-tools 34 自带的 aapt2。）
  * 若 .tooling 工具链缺失，会自动调用 scripts/android/setup-toolchain.ps1（仅写入 .tooling/）。

.PARAMETER Offline
  给 Gradle 加 --offline，完全离线构建（依赖缓存已在 .tooling/gradle-home 时可用）。

.PARAMETER Clean
  先执行 Gradle clean 再构建。

.PARAMETER SkipVerify
  跳过 aapt / apksigner / zipalign / assets 校验（默认不跳过）。

.PARAMETER JdkHome
  JDK 17 目录；默认依次尝试 JAVA_HOME、本机已有 Microsoft JDK 17。

.EXAMPLE
  pwsh -NoProfile -File scripts/android/build.ps1
  pwsh -NoProfile -File scripts/android/build.ps1 -Offline
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts/android/build.ps1 -Clean
#>
[CmdletBinding()]
param(
    [switch]$Offline,
    [switch]$Clean,
    [switch]$SkipVerify,
    [string]$JdkHome = ''
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false) } catch { }

# ---------------------------------------------------------------------------------------------
# 路径（全部相对脚本位置，可从任意工作目录调用）
# ---------------------------------------------------------------------------------------------
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectRoot = (Resolve-Path -LiteralPath (Join-Path $scriptDir '..\..')).Path
$toolingDir = Join-Path $projectRoot '.tooling'
$androidDir = Join-Path $projectRoot 'android'
$sdkDir = Join-Path $toolingDir 'android-sdk'
$buildToolsDir = Join-Path $sdkDir 'build-tools\34.0.0'
$gradleBat = Join-Path $toolingDir 'gradle\gradle-8.7\bin\gradle.bat'
$gradleUserHome = Join-Path $toolingDir 'gradle-home'
$androidUserHome = Join-Path $toolingDir 'android-user'
$homeDir = Join-Path $toolingDir 'home'
$tempDir = Join-Path $toolingDir 'tmp'
$distDir = Join-Path $projectRoot 'dist'
$apkName = '拾略-v1.9.1-debug.apk'
$apkOut = Join-Path $distDir $apkName

foreach ($dir in @($gradleUserHome, $androidUserHome, $homeDir, $tempDir, $distDir)) {
    if (-not (Test-Path -LiteralPath $dir)) {
        New-Item -ItemType Directory -Force -Path $dir | Out-Null
    }
}

function Assert-True {
    param([bool]$Condition, [string]$Message)
    if (-not $Condition) { throw "校验失败: $Message" }
}

function Get-StreamSha256 {
    param([System.IO.Stream]$Stream)
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try {
        return ([System.BitConverter]::ToString($sha.ComputeHash($Stream)) -replace '-', '').ToLowerInvariant()
    } finally {
        $sha.Dispose()
    }
}

# 与 AAPT 默认忽略规则对齐：隐藏文件/目录、CVS、thumbs.db、picasa.ini、*.scc、*~ 不会进 APK。
function Test-IgnoredAssetPath {
    param([string]$RelativePath)
    foreach ($segment in $RelativePath.Split('/')) {
        if ($segment.StartsWith('.')) { return $true }
        if ($segment -match '^(CVS|thumbs\.db|picasa\.ini)$') { return $true }
        if ($segment -match '\.scc$') { return $true }
    }
    if ($RelativePath.EndsWith('~')) { return $true }
    return $false
}

# ---------------------------------------------------------------------------------------------
# JDK 17（只用本机已有，不下载）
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
# 环境变量：所有 Gradle / Android 缓存与临时目录都钉在项目 .tooling/ 内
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
# Gradle daemon 的 user.home 也钉在项目内：AGP 的 analytics.settings 会写到 user.home/.android。
# 通过 JAVA_TOOL_OPTIONS 注入到 Gradle 客户端及其派生的 daemon（启动时会打印一行 Picked up JAVA_TOOL_OPTIONS，属正常）。
$env:JAVA_TOOL_OPTIONS = "-Duser.home=$homeDir"

# ---------------------------------------------------------------------------------------------
# 工具链检查；缺失时自动安装（仅 .tooling/）
# ---------------------------------------------------------------------------------------------
$requiredTools = @(
    @{ Label = 'Gradle 8.7'; Path = $gradleBat },
    @{ Label = 'Android platform 34'; Path = (Join-Path $sdkDir 'platforms\android-34\android.jar') },
    @{ Label = 'build-tools 34.0.0 (aapt2)'; Path = (Join-Path $buildToolsDir 'aapt2.exe') },
    @{ Label = 'build-tools 34.0.0 (apksigner)'; Path = (Join-Path $buildToolsDir 'apksigner.bat') }
)
$missingTools = @($requiredTools | Where-Object { -not (Test-Path -LiteralPath $_.Path) } | ForEach-Object { $_.Label })
if ($missingTools.Count -gt 0) {
    Write-Host "[toolchain] 缺少 $($missingTools -join '、')，自动运行 setup-toolchain.ps1（仅写入 .tooling/）..."
    $setupScript = Join-Path $scriptDir 'setup-toolchain.ps1'
    if (-not (Test-Path -LiteralPath $setupScript)) { throw "工具链不完整，且找不到 $setupScript" }
    & $setupScript -JdkHome $resolvedJdk
    $missingTools = @($requiredTools | Where-Object { -not (Test-Path -LiteralPath $_.Path) } | ForEach-Object { $_.Label })
    if ($missingTools.Count -gt 0) { throw "工具链安装后仍缺少: $($missingTools -join '、')" }
}

# ---------------------------------------------------------------------------------------------
# 项目内调试签名（缺失时用 JDK keytool 生成；不触碰 ~/.android/debug.keystore）
# ---------------------------------------------------------------------------------------------
$keystorePath = Join-Path $androidDir 'keystore\debug.keystore'
if (-not (Test-Path -LiteralPath $keystorePath)) {
    Write-Host '[signing] 生成项目内调试签名 android/keystore/debug.keystore ...'
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $keystorePath) | Out-Null
    & (Join-Path $resolvedJdk 'bin\keytool.exe') -genkeypair -v `
        -keystore $keystorePath -storepass android -alias androiddebugkey -keypass android `
        -dname 'CN=Android Debug,O=Android,C=US' -keyalg RSA -keysize 2048 -validity 10000 | Out-Host
    if ($LASTEXITCODE -ne 0) { throw 'keytool 生成调试签名失败' }
}

# ---------------------------------------------------------------------------------------------
# 本次打包使用的网页资源
# ---------------------------------------------------------------------------------------------
$webAppDir = Join-Path $projectRoot 'app'
$placeholderDir = Join-Path $androidDir 'app\placeholder-assets'
$webIntegrated = Test-Path -LiteralPath (Join-Path $webAppDir 'index.html') -PathType Leaf
$assetSourceRoot = if ($webIntegrated) { $webAppDir } else { $placeholderDir }
$assetSourceLabel = if ($webIntegrated) { 'app/（集成版网页资源）' } else { 'android/app/placeholder-assets（占位页）' }

Write-Host ''
Write-Host '================ 拾略 Android debug 构建 ================'
Write-Host "项目根         : $projectRoot"
Write-Host "JDK            : $resolvedJdk"
Write-Host "ANDROID_HOME   : $sdkDir"
Write-Host "GRADLE_USER_HOME: $gradleUserHome"
Write-Host "网页资源       : $assetSourceLabel"
Write-Host "离线模式       : $Offline；Clean: $Clean"
Write-Host ''

# ---------------------------------------------------------------------------------------------
# Gradle 构建
# ---------------------------------------------------------------------------------------------
$tasks = @()
if ($Clean) { $tasks += 'clean' }
$tasks += 'printWebAssetSource'
$tasks += 'assembleDebug'

$gradleArgs = @(
    '--console=plain',
    '--stacktrace',
    '--no-watch-fs',
    '-p', $androidDir
)
if ($Offline) { $gradleArgs += '--offline' }
$gradleArgs += $tasks

Write-Host "[gradle] $gradleBat $($gradleArgs -join ' ')"
& $gradleBat @gradleArgs
$gradleExit = $LASTEXITCODE
if ($gradleExit -ne 0) { throw "Gradle 构建失败（exit $gradleExit）" }

$builtApk = Join-Path $androidDir 'app\build\outputs\apk\debug\app-debug.apk'
if (-not (Test-Path -LiteralPath $builtApk)) { throw "Gradle 构建结束但未找到 $builtApk" }

# ---------------------------------------------------------------------------------------------
# 校验（先校验构建输出，全部通过后才覆盖 dist/，避免失败时留下与新 APK 不匹配的旧指纹）
# ---------------------------------------------------------------------------------------------
$verifyApk = $builtApk
$assetFileCount = 0
if (-not $SkipVerify) {
    Write-Host ''
    Write-Host '[verify] aapt2 dump badging ...'
    # 注意：老 aapt.exe 在含中文的路径下会以 "Illegal byte sequence" 打不开 APK；aapt2 支持 Unicode 路径。
    $aaptExe = Join-Path $buildToolsDir 'aapt2.exe'
    $badging = (& $aaptExe dump badging $verifyApk | Out-String)
    if ($LASTEXITCODE -ne 0) { throw 'aapt2 dump badging 失败' }

    $badgeSummary = @($badging -split "`r?`n" | Where-Object {
            $_ -match '^(package:|sdkVersion:|targetSdkVersion:|application-label:|launchable-activity:|uses-permission)'
        })
    foreach ($line in $badgeSummary) { Write-Host "  [aapt2] $line" }

    Assert-True ($badging -match "(?m)^package: name='com\.shilue\.app' versionCode='15' versionName='1\.9\.1'") '包名/versionCode/versionName 不符（应为 com.shilue.app / 15 / 1.9.1）'
    Assert-True ($badging -match "(?m)^sdkVersion:'26'\r?$") 'minSdk 应为 26'
    Assert-True ($badging -match "(?m)^targetSdkVersion:'34'\r?$") 'targetSdk 应为 34'
    Assert-True ($badging -match "(?m)^application-label:'拾略'\r?$") '应用名应为「拾略」'
    Assert-True ($badging -match "launchable-activity: name='com\.shilue\.app\.MainActivity'") '启动 Activity 应为 com.shilue.app.MainActivity'
    Assert-True ($badging -match "application-icon-\d+:'res/") '未找到应用图标资源'

    # 权限：INTERNET 是 Android WebView 加载 https://appassets... 本地资源的硬性前提（缺少会 ERR_CACHE_MISS）；
    # 本应用在 shouldInterceptRequest 中本地返回 assets，其它 http(s) 子资源一律 404，不产生实际网络访问。
    # androidx.core 还会在合并清单时自动加一个 signature 级自定义权限 DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION。
    # 不允许网络状态、相册、存储、相机等其它权限。
    $permissionLines = @($badging -split "`r?`n" | Where-Object { $_ -match '^uses-permission(?:-sdk-\d+)?:' })
    $allowedPermissions = @(
        "name='android.permission.INTERNET'",
        "name='com.shilue.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'"
    )
    $unexpectedPermissions = @($permissionLines | Where-Object {
            $line = $_
            -not ($allowedPermissions | Where-Object { $line -match [regex]::Escape($_) })
        })
    Assert-True ($unexpectedPermissions.Count -eq 0) "APK 声明了预期之外的权限: $($unexpectedPermissions -join '; ')"
    Assert-True ($badging.Contains("android.permission.INTERNET")) '缺少 android.permission.INTERNET：WebView 加载本地 https assets 需要它，否则会出现 net::ERR_CACHE_MISS'
    foreach ($forbidden in @('android.permission.ACCESS_NETWORK_STATE', 'android.permission.READ_EXTERNAL_STORAGE', 'android.permission.WRITE_EXTERNAL_STORAGE', 'android.permission.READ_MEDIA_IMAGES', 'android.permission.READ_MEDIA_VIDEO', 'android.permission.READ_MEDIA_VISUAL_USER_SELECTED', 'android.permission.CAMERA')) {
        Assert-True (-not $badging.Contains($forbidden)) "不应声明 $forbidden"
    }
    Write-Host "  [aapt2] 权限检查通过：仅 INTERNET（WebView 本地 https 资源所必需，网络子资源由 shouldInterceptRequest 拦截）+ 自动注入的 signature 级自卫权限；无网络状态 / 相册 / 存储 / 相机等权限（共 $($permissionLines.Count) 条）"

    Write-Host '[verify] apksigner verify ...'
    $apksigner = Join-Path $buildToolsDir 'apksigner.bat'
    $signOut = (& $apksigner verify --verbose --print-certs $verifyApk | Out-String)
    if ($LASTEXITCODE -ne 0) { Write-Host $signOut; throw 'apksigner verify 未通过' }
    Assert-True ($signOut -match 'Verifies') 'apksigner 输出中未出现 Verifies'
    @($signOut -split "`r?`n" | Where-Object { $_ -match '^(Verifies|Verified using|Signer #1 certificate DN:)' }) | ForEach-Object { Write-Host "  [apksigner] $_" }

    Write-Host '[verify] zipalign -c -v 4 ...'
    $zipalignOut = (& (Join-Path $buildToolsDir 'zipalign.exe') -c -v 4 $verifyApk | Out-String)
    if ($LASTEXITCODE -ne 0) { Write-Host $zipalignOut; throw 'zipalign 校验未通过' }
    Write-Host '  [zipalign] OK'

    Write-Host '[verify] APK 内 assets 与源目录逐文件 SHA256 比对 ...'
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip = [System.IO.Compression.ZipFile]::OpenRead($verifyApk)
    try {
        $assetEntries = @($zip.Entries | Where-Object {
                $_.FullName.StartsWith('assets/') -and -not $_.FullName.EndsWith('/')
            })
        $assetFileCount = $assetEntries.Count
        $actualNames = @($assetEntries | ForEach-Object { $_.FullName.Substring('assets/'.Length) })

        $indexEntry = $assetEntries | Where-Object { $_.FullName -ceq 'assets/index.html' } | Select-Object -First 1
        Assert-True ($null -ne $indexEntry) 'APK 内缺少 assets/index.html（入口）'

        $expectedAll = @(Get-ChildItem -LiteralPath $assetSourceRoot -Recurse -File -Force | ForEach-Object {
                $_.FullName.Substring($assetSourceRoot.Length + 1).Replace('\', '/')
            })
        $expectedEffective = @($expectedAll | Where-Object { -not (Test-IgnoredAssetPath $_) })
        Assert-True ($expectedEffective -ccontains 'index.html') "源目录 $assetSourceRoot 中没有 index.html"

        $missing = @($expectedEffective | Where-Object { $actualNames -cnotcontains $_ })
        Assert-True ($missing.Count -eq 0) "APK 缺少源目录中的 assets: $($missing -join ', ')"

        $extra = @($actualNames | Where-Object { $expectedEffective -cnotcontains $_ })
        if ($extra.Count -gt 0) {
            Write-Warning "APK 内存在源目录之外的 assets（可能由依赖/构建生成）: $($extra -join ', ')"
        }

        $mismatch = @()
        foreach ($relative in $expectedEffective) {
            $entry = $assetEntries | Where-Object { $_.FullName -ceq ('assets/' + $relative) } | Select-Object -First 1
            $stream = $entry.Open()
            try { $entryHash = Get-StreamSha256 $stream } finally { $stream.Dispose() }
            $sourcePath = Join-Path $assetSourceRoot ($relative.Replace('/', '\'))
            $sourceHash = (Get-FileHash -LiteralPath $sourcePath -Algorithm SHA256).Hash.ToLowerInvariant()
            if ($entryHash -ne $sourceHash) { $mismatch += $relative }
        }
        Assert-True ($mismatch.Count -eq 0) "以下 assets 在 APK 内与源文件内容不一致: $($mismatch -join ', ')。如果此时正在编辑 app/，请等文件写完再重新运行本脚本。"

        $ignoredCount = $expectedAll.Count - $expectedEffective.Count
        Write-Host "  [assets] $assetFileCount 个文件逐字节一致（忽略的隐藏/系统文件: $ignoredCount）"
    } finally {
        $zip.Dispose()
    }

    # 轻量完整性提示（只警告、不阻断）：index.html 直接引用的本地 href/src 是否都在本次源目录里。
    # 有些引用是运行时拼出来的或由 CSS 再引用，这里只做最直观的一层，帮助发现“网页源文件还没写齐”。
    $indexPath = Join-Path $assetSourceRoot 'index.html'
    if (Test-Path -LiteralPath $indexPath) {
        $html = Get-Content -LiteralPath $indexPath -Raw -Encoding UTF8
        $missingRefs = @()
        foreach ($match in [regex]::Matches($html, '(?i)(?:href|src)\s*=\s*["'']([^"'']+)["'']')) {
            $ref = $match.Groups[1].Value.Trim()
            if (-not $ref) { continue }
            if ($ref.StartsWith('#') -or $ref -match '^(?i)(data|blob|javascript|mailto|tel|about):' -or $ref.StartsWith('//')) { continue }
            if ($ref -match '^[a-zA-Z][a-zA-Z0-9+.-]*:') { continue }   # http(s): 等外部绝对地址不检查
            # 注意：局部变量不能叫 $clean —— PowerShell 变量名不区分大小写，会和 [switch]$Clean 参数冲突。
            $cleanRef = ($ref -split '[?#]')[0]
            $cleanRef = $cleanRef -replace '^(\./)+', ''
            $cleanRef = $cleanRef.TrimStart('/')
            if (-not $cleanRef) { continue }
            $candidate = Join-Path $assetSourceRoot ($cleanRef.Replace('/', '\'))
            if (-not (Test-Path -LiteralPath $candidate -PathType Leaf)) { $missingRefs += $ref }
        }
        if ($missingRefs.Count -gt 0) {
            Write-Warning "index.html 引用的本地文件在源目录中不存在: $($missingRefs -join ', ') —— 网页源文件可能尚未写齐（APK 结构与签名校验不受影响）。"
        } else {
            Write-Host '  [html-refs] index.html 的本地 href/src 引用均存在'
        }
    }
    # 原生壳契约防回归：WebViewAssetLoader 只有在 shouldInterceptRequest 中调用才会生效。
    # 只 new 了 WebViewAssetLoader 而不拦截，WebView 会把它当成真实网络地址，缺 INTERNET 时即报 net::ERR_CACHE_MISS。
    $mainActivitySource = Get-Content -LiteralPath (Join-Path $androidDir 'app\src\main\java\com\shilue\app\MainActivity.java') -Raw -Encoding UTF8
    Assert-True ($mainActivitySource -match 'WebResourceResponse\s+shouldInterceptRequest\s*\([^)]*WebResourceRequest' -and $mainActivitySource -match 'assetLoader\.shouldInterceptRequest\s*\(') 'MainActivity 缺少 shouldInterceptRequest → assetLoader.shouldInterceptRequest 调用：本地 assets 将无法加载（ERR_CACHE_MISS）'
    $manifestSource = Get-Content -LiteralPath (Join-Path $androidDir 'app\src\main\AndroidManifest.xml') -Raw -Encoding UTF8
    Assert-True ($manifestSource -match 'android\.permission\.INTERNET') 'AndroidManifest.xml 缺少 INTERNET 权限：WebView 加载本地 https assets 会报 ERR_CACHE_MISS'
    Assert-True ($mainActivitySource -match 'setOnApplyWindowInsetsListener' -and $mainActivitySource -match '__setNativeInsets' -and $mainActivitySource -match 'setOverlayBars') 'MainActivity 缺少全面屏安全区/软键盘 insets 注入或弹层/看图系统栏模式切换：全面屏适配不完整'
    $stylesSource = Get-Content -LiteralPath (Join-Path $assetSourceRoot 'styles.css') -Raw -Encoding UTF8
    Assert-True ($stylesSource -match '--safe-top:' -and $stylesSource -match 'var\(--safe-bottom\)' -and $stylesSource -match '--ime-bottom') 'styles.css 缺少安全区/软键盘变量接入'
    $postRule = [regex]::Match($stylesSource, '(?m)^\.post-screen\s*\{')
    $viewerSurface = [regex]::Match($stylesSource, '(?m)^\.viewer-surface\s*\{')
    Assert-True ($postRule.Success -and $viewerSurface.Success) 'styles.css 缺少攻略册或看图器样式段'
    $postStylesSource = $stylesSource.Substring([Math]::Min($postRule.Index, $viewerSurface.Index))
    Assert-True (-not ($postStylesSource -match 'env\(safe-area-inset')) '攻略册与看图器安全区必须使用原生注入的 --safe-*，不能回退到 WebView 中为 0 的 env()'
    Assert-True (-not ($postStylesSource -match '\.viewer-surface\.is-chrome-hidden\s+\.viewer__img')) '隐藏看图工具栏时不得改动图片尺寸/圆角/阴影，避免缩放跳动'
    Assert-True ($stylesSource -match '--photo-bg:\s*#f2f2f2' -and $stylesSource -match '--photo-surface:\s*#ffffff' -and $stylesSource -match '\.screen-leaving\s*\{' -and $stylesSource -match '\.batch-bar\s*\{') 'styles.css 缺少分层浅灰画布/白色编辑面、无拉伸页面退场动画或批量选择条样式'
    Assert-True (-not ($stylesSource -match '\.book-flight\b')) 'styles.css 不应残留会拉伸图片的 .book-flight 样式'
    $bookRule = [regex]::Match($stylesSource, '\.post-slide > img\s*\{[^}]*\}').Value
    Assert-True ($bookRule -match 'border-radius:\s*10px' -and $bookRule -match 'box-shadow:') '攻略图应为 10px 小圆角并带阴影'
    $slideRule = [regex]::Match($stylesSource, '(?m)^\.post-slide\s*\{[^}]*\}').Value
    Assert-True ($slideRule -match '36px' -and $slideRule -match 'var\(--safe-top\)') '攻略图底部必须预留 36px 阴影缓冲区，防止阴影堆到圆角编辑面板'
    $panelRule = [regex]::Match($stylesSource, '(?m)^\.post-panel\s*\{[^}]*\}').Value
    Assert-True ($panelRule -match 'background:\s*var\(--photo-surface\)' -and $panelRule -match 'box-shadow:') '下半编辑面板必须使用独立更亮的奶白表面与上沿层次，不能与圆角外画布同色'
    $viewerRule = [regex]::Match($stylesSource, '\.viewer__img\s*\{[^}]*\}').Value
    Assert-True ($viewerRule -match 'border-radius:\s*10px' -and $viewerRule -match 'box-shadow:') '全屏看图图片应为 10px 圆角并带阴影'
    $appSource = Get-Content -LiteralPath (Join-Path $assetSourceRoot 'js\app.js') -Raw -Encoding UTF8
    Assert-True ($appSource -match "state\.view === 'book'" -and $appSource -match "mode = 'paper'" -and $appSource -match "top\.kind === 'viewer'\) mode = 'paper'") '页面脚本缺少浅色攻略册/看图器的 paper 系统栏模式'
    Assert-True ($appSource -match 'requestIdleCallback' -and $appSource -match 'scheduleViewerUpgrade') '看图器升级原图必须延后到入场结束并让出交互' 
    Assert-True ($appSource -match 'function beginScreenLeave' -and $appSource -match 'function playBookOpenMotion' -and $appSource -match 'bindLibraryPressGestures' -and $appSource -match 'function askDeleteBatchSelection') '页面脚本缺少无拉伸页面转场或长按批量选择/删除实现'
    Assert-True (-not ($appSource -match 'createBookFlight|createViewerFlight|viewerTargetRect')) '页面脚本不应残留会以不同横纵倍率拉伸图片的飞行层实现'
    $javaSource = Get-Content -LiteralPath (Join-Path $androidDir 'app\src\main\java\com\shilue\app\MainActivity.java') -Raw -Encoding UTF8
    Assert-True ($javaSource -match '"paper"\.equals\(mode\)' -and $javaSource -match 'boolean paperBars = "paper"\.equals\(overlayBarMode\)') '原生壳缺少浅色 paper 系统栏模式（强制两条栏都用深色图标）'
    Assert-True (-not ($appSource -match 'renderGear|openGearMoveSheet|gearNodes')) '页面脚本不应残留已取消的装备版测试代码'
    $dbSource = Get-Content -LiteralPath (Join-Path $assetSourceRoot 'js\db.js') -Raw -Encoding UTF8
    Assert-True ($dbSource -match 'DB_VERSION = 1' -and -not ($dbSource -match 'gearNodes|GEAR_DB_NAME')) 'db.js 应回到纯相册版 v1，不保留装备测试库'
    Assert-True ($appSource -match 'GALLERY_PAGE_SIZE = 24' -and $appSource -match 'prepareGalleryWindow' -and $appSource -match 'releaseGalleryWindow' -and $appSource -match 'syncPostSlideWindow') '页面脚本缺少分页图片窗口或攻略册相邻窗口释放实现'
    Assert-True ($appSource -match 'bindPager' -and $appSource -match 'scrollend' -and $stylesSource -match '\.main-pager\s*\{[^}]*scroll-snap-type:\s*x mandatory' -and $stylesSource -match '\.main-pane\s*\{[^}]*scroll-snap-stop:\s*always') '缺少主页原生分页吸附与路由同步'
    Assert-True ($appSource -match 'function beginScreenLeave' -and $appSource -match 'function playBookOpenMotion') '应保留底部导航切页与攻略册/看图器的无拉伸转场'
    Assert-True ($stylesSource -match '\.gallery-pager\s*\{' -and $stylesSource -match '\.post-slide > img:not\(\[src\]\)') 'styles.css 缺少分页器或离页图片隐藏样式'
    $mainScreenRule = [regex]::Match($stylesSource, '\.screen--home,\s*\.screen--images,\s*\.screen--settings\s*\{[^}]*\}').Value
    Assert-True (-not ($mainScreenRule -match 'will-change|translateZ|backface-visibility|touch-action')) '主页由原生滚动处理，不应添加常驻合成层'
    Assert-True (-not ($stylesSource -match 'touch-action:\s*pan-y')) '不应残留滑屏专用 pan-y 规则'
    $darkRule = [regex]::Match($stylesSource, 'html\[data-theme="dark"\]\s*\{[^}]*\}').Value
    Assert-True ($darkRule -match '--ink:\s*#f7f7f7' -and $darkRule -match '--on-tint:\s*#ffd1da' -and $stylesSource -match '\.dock__item\.is-active \.dock__symbol\s*\{[^}]*var\(--on-tint\)') '深色主题需提供高对比文字及选中导航图标'
    Assert-True ($stylesSource -match '\.layout-button\[aria-pressed="true"\]' -and $stylesSource -match '\.book-grid\.is-list' -and $stylesSource -match '\.masonry\.is-compact') '书架和图片页布局切换样式缺失'
    $adaptive = Get-Content -LiteralPath (Join-Path $androidDir 'app\src\main\res\mipmap-anydpi-v26\ic_launcher.xml') -Raw -Encoding UTF8
    $adaptive33 = Get-Content -LiteralPath (Join-Path $androidDir 'app\src\main\res\mipmap-anydpi-v33\ic_launcher.xml') -Raw -Encoding UTF8
    $splash = Get-Content -LiteralPath (Join-Path $androidDir 'app\src\main\res\drawable\ic_splash.xml') -Raw -Encoding UTF8
    $colors = Get-Content -LiteralPath (Join-Path $androidDir 'app\src\main\res\values\colors.xml') -Raw -Encoding UTF8
    Assert-True ($adaptive -match '@drawable/ic_launcher_foreground' -and $adaptive33 -match '@drawable/ic_launcher_foreground' -and $colors -match 'ic_launcher_background">#FFE891' -and $splash -match 'ic_splash_art') '原生自适应应使用烘焙安全区的前景PNG，旧系统启动徽标应改用不透明白底专用图'
    Assert-True (-not ($adaptive33 -match 'monochrome') -and -not (Test-Path -LiteralPath (Join-Path $androidDir 'app\src\main\res\drawable\ic_launcher_monochrome.xml'))) 'Android 13 单色层仍指向旧图标，应移除'
    $foregroundPng = Join-Path $androidDir 'app\src\main\res\drawable-nodpi\ic_launcher_foreground.png'
    $foregroundXml = Join-Path $androidDir 'app\src\main\res\drawable\ic_launcher_foreground.xml'
    Assert-True (Test-Path -LiteralPath $foregroundPng) '缺少烘焙好透明安全区的自适应前景PNG'
    Assert-True (-not (Test-Path -LiteralPath $foregroundXml)) '不应再使用layer-list dp容器来缩放前景，启动器可能忽略其尺寸而把图标放大切角'
    $foregroundBytes = [IO.File]::ReadAllBytes($foregroundPng)
    $foregroundWidth = ([int]$foregroundBytes[16] -shl 24) -bor ([int]$foregroundBytes[17] -shl 16) -bor ([int]$foregroundBytes[18] -shl 8) -bor [int]$foregroundBytes[19]
    $foregroundHeight = ([int]$foregroundBytes[20] -shl 24) -bor ([int]$foregroundBytes[21] -shl 16) -bor ([int]$foregroundBytes[22] -shl 8) -bor [int]$foregroundBytes[23]
    Assert-True ($foregroundWidth -eq 432 -and $foregroundHeight -eq 432 -and $foregroundBytes[25] -eq 6) '自适应前景必须是432×432 RGBA PNG：108dp画布，内嵌约176px(44dp)照片书签与透明安全区'
    $splashPng = Join-Path $androidDir 'app\src\main\res\drawable-xxxhdpi\ic_splash_art.png'
    Assert-True (Test-Path -LiteralPath $splashPng) '缺少Android专用不透明白底启动图'
    $splashBytes = [IO.File]::ReadAllBytes($splashPng)
    $splashWidth = ([int]$splashBytes[16] -shl 24) -bor ([int]$splashBytes[17] -shl 16) -bor ([int]$splashBytes[18] -shl 8) -bor [int]$splashBytes[19]
    $splashHeight = ([int]$splashBytes[20] -shl 24) -bor ([int]$splashBytes[21] -shl 16) -bor ([int]$splashBytes[22] -shl 8) -bor [int]$splashBytes[23]
    Assert-True ($splashWidth -eq 1152 -and $splashHeight -eq 1152 -and $splashBytes[25] -eq 2) 'Android启动图必须是1152×1152不透明RGB白底专用PNG，不能带alpha黑边'
    $splashTheme = Get-Content -LiteralPath (Join-Path $androidDir 'app\src\main\res\values-v31\themes.xml') -Raw -Encoding UTF8
    Assert-True ($splashTheme -match 'windowSplashScreenAnimatedIcon">@drawable/ic_splash_art' -and $splashTheme -match 'windowSplashScreenIconBackgroundColor">@color/cream') 'Android 12+ 启动画面应直接显示不透明白底专用图，并保留白色遮罩底，彻底避免透明图黑圈'
    Assert-True ($stylesSource -match '\.boot__icon\s*\{[^}]*width:\s*96px[^}]*object-fit:\s*contain;' -and -not ([regex]::Match($stylesSource, '\.boot__icon\s*\{[^}]*\}').Value -match 'drop-shadow|filter:')) 'Web 加载页图标不应叠加暗色投影/描边，避免出现黑圈'
    Assert-True ($appSource -match 'class="brand-mark ' -and $appSource -match 'assets/icons/icon-192.png' -and $appSource -match 'assets/icons/album.svg' -and (Test-Path -LiteralPath (Join-Path $assetSourceRoot 'assets/icons/album.svg'))) '应用内品牌标识和空书架插画缺失'
    $artMasterPath = Join-Path $projectRoot 'tools\icon-art.svg'
    Assert-True (Test-Path -LiteralPath $artMasterPath) '缺少自绘图标矢量源 tools/icon-art.svg'
    $artMaster = Get-Content -LiteralPath $artMasterPath -Raw -Encoding UTF8
    $webSvg = Get-Content -LiteralPath (Join-Path $assetSourceRoot 'assets\icons\icon.svg') -Raw -Encoding UTF8
    Assert-True ($artMaster -match 'id="mark"' -and $artMaster -match 'id="ribbon"' -and $artMaster -match '#FFE891' -and $webSvg -ceq $artMaster) '图标应为独立重绘的晴日图册矢量图标，发布icon.svg需与tools母稿一致'
    Assert-True ((Get-Content -LiteralPath (Join-Path $assetSourceRoot 'index.html') -Raw -Encoding UTF8) -match 'class="boot__icon"' -and (Get-Content -LiteralPath (Join-Path $assetSourceRoot 'manifest.webmanifest') -Raw -Encoding UTF8) -match 'assets/icons/icon-512.png') 'Web 加载图标或 manifest 图标未切换'
    Write-Host '  [webview] assetLoader.shouldInterceptRequest 已接线；INTERNET 权限存在；全面屏 insets 与 setOverlayBars 桥接存在'
    Write-Host '  [webview] 攻略册安全区/无拉伸转场、图片窗口释放、原生主页滑屏与底部导航、暗色对比、烘焙前景与不透明启动图检查通过'
    Write-Host '[verify] 全部通过：aapt2 / apksigner / zipalign / assets 完整性'
} else {
    Write-Warning '已按 -SkipVerify 跳过 aapt2 / apksigner / zipalign / assets 校验。'
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip = [System.IO.Compression.ZipFile]::OpenRead($verifyApk)
    try {
        $assetFileCount = @($zip.Entries | Where-Object { $_.FullName.StartsWith('assets/') -and -not $_.FullName.EndsWith('/') }).Count
    } finally {
        $zip.Dispose()
    }
}

if ($SkipVerify) {
    Write-Host "[dist] 复制 APK（未校验）-> $apkOut"
} else {
    Write-Host "[dist] 复制通过校验的 APK -> $apkOut"
}
Copy-Item -LiteralPath $builtApk -Destination $apkOut -Force
if (-not (Test-Path -LiteralPath $apkOut)) { throw "复制 APK 到 dist 失败" }

if (-not $webIntegrated) {
    Write-Warning '本次 APK 打包的是占位页 android/app/placeholder-assets（app/index.html 尚不存在）。app/ 就绪后重新运行本脚本即可生成集成版 APK。'
}

# ---------------------------------------------------------------------------------------------
# 指纹与构建信息
# ---------------------------------------------------------------------------------------------
$apkItem = Get-Item -LiteralPath $apkOut
$sha = (Get-FileHash -LiteralPath $apkOut -Algorithm SHA256).Hash.ToLowerInvariant()
$size = $apkItem.Length
# 用无 BOM UTF-8 写校验文件，文件名里的中文才不会被 ASCII 编码变成 "??"；格式与 sha256sum 兼容。
[System.IO.File]::WriteAllText("$apkOut.sha256", "$sha  $apkName`n", (New-Object System.Text.UTF8Encoding($false)))

$assetLabelShort = if ($webIntegrated) { 'app/ (integrated)' } else { 'android/app/placeholder-assets (placeholder)' }
$buildInfo = @(
    'app=拾略'
    'package=com.shilue.app'
    'versionName=1.9.1'
    'versionCode=15'
    'channel=official'
    'minSdk=26'
    'targetSdk=34'
    "apk=$apkName"
    "sha256=$sha"
    "sizeBytes=$size"
    "builtAt=$((Get-Date).ToString('yyyy-MM-ddTHH:mm:ssK'))"
    "webAssets=$assetLabelShort"
    "webAssetFiles=$assetFileCount"
    "verified=$(-not $SkipVerify)"
)
Set-Content -LiteralPath (Join-Path $distDir 'build-info.txt') -Value $buildInfo -Encoding UTF8

Write-Host ''
Write-Host '================ 构建成功 ================'
Write-Host "APK    : $apkOut"
Write-Host ("体积   : {0:N0} bytes ({1:N2} MiB)" -f $size, ($size / 1MB))
Write-Host "SHA256 : $sha"
Write-Host "资源   : $assetLabelShort；APK 内 assets 文件数: $assetFileCount"
Write-Host "校验   : $(if ($SkipVerify) { '已跳过（-SkipVerify）' } else { 'aapt2 / apksigner / zipalign / assets 完整性 全部通过' })"
Write-Host "指纹   : $apkOut.sha256"
Write-Host "信息   : $(Join-Path $distDir 'build-info.txt')"
Write-Host ''
if (-not $webIntegrated) {
    Write-Host '提示：app/index.html 就绪后再次运行本脚本，会自动改为打包 app/ 并重新校验。'
}
