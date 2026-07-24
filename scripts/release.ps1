# Ships the version currently in package.json, end to end:
#   build installer -> GitHub release on aside-releases -> DOWNLOAD_URL -> push.
# Bump "version" in package.json BEFORE running. Usage: npm run release
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root

$gh = if (Get-Command gh -ErrorAction SilentlyContinue) { 'gh' }
      else { 'C:\Program Files\GitHub CLI\gh.exe' }

$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
$tag = "v$version"
$setup = "release\Aside-Setup-$version.exe"

if (git status --porcelain) {
  throw 'working tree is dirty - commit or stash before releasing'
}

# The what's-new popup reads changelog.json; a version with no entry there ships
# an update nobody is told about.
$changelog = Get-Content (Join-Path $root 'src\renderer\changelog.json') -Raw | ConvertFrom-Json
if (-not $changelog.PSObject.Properties.Name.Contains($version)) {
  throw "src/renderer/changelog.json has no entry for $version - add the release notes before releasing"
}

Write-Host "== Building Aside $version"
npm run dist
if ($LASTEXITCODE -ne 0) { throw 'npm run dist failed' }
if (-not (Test-Path $setup)) { throw "expected artifact $setup not found" }

Write-Host "== Publishing $tag to andresgumu/aside-releases"
$notes = "Aside $version. Windows may show a SmartScreen warning (unsigned beta) - click More info, then Run anyway. Site: https://setaside.dev - Report bugs: https://tally.so/r/44yveA"
& $gh release create $tag --repo andresgumu/aside-releases --title "Aside $version" --notes $notes $setup "$setup.blockmap" 'release\latest.yml'
if ($LASTEXITCODE -ne 0) { throw 'gh release create failed' }

Write-Host '== Updating DOWNLOAD_URL'
$constsPath = Join-Path $root 'site\src\consts.js'
$content = [IO.File]::ReadAllText($constsPath)
$updated = $content -replace 'Aside-Setup-[\d.]+\.exe', "Aside-Setup-$version.exe"
[IO.File]::WriteAllText($constsPath, $updated)

git add site/src/consts.js
git commit -m "release: v$version"
git push

Write-Host "== Done. $tag is live; Cloudflare is deploying the site update."
Write-Host "   https://github.com/andresgumu/aside-releases/releases/tag/$tag"
