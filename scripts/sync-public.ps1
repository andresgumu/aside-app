# Publishes the app source to the public mirror at andresgumu/aside-app,
# with site/ and the AI agent files (CLAUDE.md, AGENTS.md, .claude/) stripped
# from every commit. Usage: npm run sync:public
#
# filter-repo is deterministic: the same commits and the same filter produce the
# same hashes every time, so re-running this appends new commits and the push
# fast-forwards. It never needs --force.
#
# Requires: pip install git-filter-repo
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root

if (git status --porcelain) {
  throw 'working tree is dirty - commit before syncing'
}

$work = Join-Path ([IO.Path]::GetTempPath()) "aside-public-$(Get-Random)"

try {
  Write-Host "== Cloning to $work"
  git clone --no-local --quiet $root $work
  if ($LASTEXITCODE -ne 0) { throw 'clone failed' }

  Set-Location $work
  git remote remove origin

  Write-Host '== Stripping private paths from history'
  python -m git_filter_repo --path site/ --path .claude/ --path CLAUDE.md --path AGENTS.md --invert-paths --force
  if ($LASTEXITCODE -ne 0) { throw 'git filter-repo failed' }

  # Any of these surviving the filter means the mirror would leak private files.
  $leaked = git log --all --pretty=format: --name-only | Sort-Object -Unique |
            Where-Object { $_ -like 'site/*' -or $_ -like '.claude/*' -or $_ -in 'CLAUDE.md', 'AGENTS.md' }
  if ($leaked) { throw "private paths still present in history: $($leaked -join ', ')" }

  Write-Host '== Pushing to andresgumu/aside-app'
  git remote add origin https://github.com/andresgumu/aside-app.git
  git push origin main
  if ($LASTEXITCODE -ne 0) { throw 'push failed' }

  Write-Host '== Done. https://github.com/andresgumu/aside-app'
} finally {
  Set-Location $root
  if (Test-Path $work) { Remove-Item -Recurse -Force $work -ErrorAction SilentlyContinue }
}
