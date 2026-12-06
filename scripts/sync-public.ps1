# Publishes the app source to the public mirror at andresgumu/aside-app.
# Every commit is rewritten to drop the website (site/), AI agent files, dead
# files, and an old start.bat and its Windows shortcut (the .lnk embeds the
# machine name and local paths). Every author and committer email is replaced
# with the GitHub noreply address.
# Usage: npm run sync:public
#
# filter-repo is deterministic: the same commits and the same filter produce the
# same hashes every time, so re-running this appends new commits and the push
# fast-forwards. Only after changing the filter itself does the mirror need a
# one-time force push. Run the script directly (PowerShell eats the -- in
# "npm run sync:public -- -Force"):
#   powershell -ExecutionPolicy Bypass -File scripts/sync-public.ps1 -Force
#
# Requires: pip install git-filter-repo
param([switch]$Force)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root

$publicName  = 'Andres Gumucio'
$publicEmail = '164447995+andresgumu@users.noreply.github.com'
$privatePaths = 'site/', '.claude/', 'CLAUDE.md', 'AGENTS.md', 'SETTINGS-UI.md',
                'Uncodixfy.md', '.cursorignore', '.geminiignore',
                'old_index.html', 'old_styles.css', 'start.bat', 'start.bat - Shortcut.lnk'

if (git status --porcelain) {
  throw 'working tree is dirty - commit before syncing'
}

$work = Join-Path ([IO.Path]::GetTempPath()) "aside-public-$(Get-Random)"
$mailmap = "$work.mailmap"

try {
  Write-Host "== Cloning to $work"
  git clone --no-local --quiet $root $work
  if ($LASTEXITCODE -ne 0) { throw 'clone failed' }

  Set-Location $work
  git remote remove origin

  # Built from the history so the private emails never appear in this file.
  # GitHub's own committer address (web merges) is public already; leave it.
  $emails = git log --all --format='%ae%n%ce' | Sort-Object -Unique |
            Where-Object { $_ -and $_ -ne $publicEmail -and $_ -ne 'noreply@github.com' }
  $lines = $emails | ForEach-Object { "$publicName <$publicEmail> <$_>" }
  [IO.File]::WriteAllLines($mailmap, [string[]]$lines, (New-Object Text.UTF8Encoding $false))

  Write-Host '== Rewriting history'
  $pathArgs = $privatePaths | ForEach-Object { '--path', $_ }
  python -m git_filter_repo @pathArgs --invert-paths --mailmap $mailmap --force
  if ($LASTEXITCODE -ne 0) { throw 'git filter-repo failed' }

  # Anything private surviving the filter would leak to the public mirror.
  $leaked = git log --all --pretty=format: --name-only | Sort-Object -Unique |
            Where-Object { $p = $_; $privatePaths | Where-Object { $p -eq $_ -or $p -like "$_*" } }
  if ($leaked) { throw "private paths still present in history: $($leaked -join ', ')" }

  $badEmails = git log --all --format='%ae%n%ce' | Sort-Object -Unique |
               Where-Object { $_ -ne $publicEmail -and $_ -ne 'noreply@github.com' }
  if ($badEmails) { throw "private emails still present in history: $($badEmails.Count) found" }

  Write-Host '== Pushing to andresgumu/aside-app'
  git remote add origin https://github.com/andresgumu/aside-app.git
  if ($Force) { git push --force origin main } else { git push origin main }
  if ($LASTEXITCODE -ne 0) { throw 'push failed' }

  Write-Host '== Done. https://github.com/andresgumu/aside-app'
} finally {
  Set-Location $root
  if (Test-Path $work) { Remove-Item -Recurse -Force $work -ErrorAction SilentlyContinue }
  if (Test-Path $mailmap) { Remove-Item -Force $mailmap -ErrorAction SilentlyContinue }
}
