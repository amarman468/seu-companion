# Silent background auto-sync runner for SEU Companion (Windows Task Scheduler).
# Runs from your Dhaka network where seu.edu.bd responds with HTTP 200:
#   1. Fetches live Notices, Trimester + Bi-Semester Calendar, and Tuition from seu.edu.bd.
#   2. Updates local Postgres + records/seu-live-snapshot.json (only if real content changed).
#   3. If CRON_SECRET is set in .env, pushes straight to Production Postgres + busts Vercel ISR.
#   4. If snapshot content changed on branch master with no other staged changes, commits & pushes
#      records/seu-live-snapshot.json so Vercel deploys the updated snapshot automatically.

$ErrorActionPreference = "Continue"

$RepoDir = Split-Path -Parent $PSScriptRoot
$LogDir = Join-Path $env:LOCALAPPDATA "SEU-Companion"
$LogFile = Join-Path $LogDir "auto-sync.log"
$LockFile = Join-Path $LogDir "auto-sync.lock"

New-Item -ItemType Directory -Force -Path $LogDir | Out-Null

function Write-Log([string]$Message) {
    $ts = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
    Add-Content -Path $LogFile -Value "[$ts] $Message" -Encoding UTF8
}

# Prevent overlapping scheduled runs from corrupting git index or logs
if (Test-Path $LockFile) {
    $lockAgeMin = ((Get-Date) - (Get-Item $LockFile).LastWriteTime).TotalMinutes
    if ($lockAgeMin -lt 20) {
        Write-Log "Another auto-sync instance is already running; skipping."
        exit 0
    }
    Remove-Item -Path $LockFile -Force -ErrorAction SilentlyContinue
}
Set-Content -Path $LockFile -Value $PID -Encoding UTF8

# Keep log file compact (~500 lines max)
if (Test-Path $LogFile) {
    $lines = Get-Content -Path $LogFile -ErrorAction SilentlyContinue
    if ($lines -and $lines.Count -gt 500) {
        $lines | Select-Object -Last 300 | Set-Content -Path $LogFile -Encoding UTF8
    }
}

Write-Log "Starting SEU Companion auto-sync..."

try {
    Set-Location -Path $RepoDir

    $syncOutput = & npm.cmd run sync:seu -- --only-if-changed --push-if-secret 2>&1
    $syncExit = $LASTEXITCODE
    foreach ($line in $syncOutput) {
        if ($line) { Write-Log "  $line" }
    }

    if ($syncExit -ne 0) {
        Write-Log "Sync failed with exit code $syncExit."
        exit $syncExit
    }

    # Check whether records/seu-live-snapshot.json changed (exit 1 = diff found; exit 0 = clean; >1 = error)
    & git diff --quiet -- records/seu-live-snapshot.json
    $diffExit = $LASTEXITCODE
    if ($diffExit -gt 1) {
        Write-Log "git diff failed with exit code $diffExit."
        exit $diffExit
    }
    $snapshotChanged = ($diffExit -eq 1)

    if (-not $snapshotChanged) {
        Write-Log "Auto-sync complete (no snapshot changes to commit)."
        exit 0
    }

    # Safety guard: only auto-commit/push if on master/main with no other staged or unstaged tracked edits
    $rawBranch = & git rev-parse --abbrev-ref HEAD 2>$null
    $branch = if ($rawBranch) { ([string]$rawBranch).Trim() } else { "" }
    & git diff --cached --quiet
    $hasStagedChanges = ($LASTEXITCODE -ne 0)
    & git diff --quiet -- ':!records/seu-live-snapshot.json'
    $hasOtherUnstagedChanges = ($LASTEXITCODE -ne 0)

    if ($branch -ne "master" -and $branch -ne "main") {
        Write-Log "Snapshot updated locally, skipping git push (current branch is '$branch')."
        exit 0
    }
    if ($hasStagedChanges) {
        Write-Log "Snapshot updated locally, skipping git push (other files are already staged)."
        exit 0
    }
    if ($hasOtherUnstagedChanges) {
        Write-Log "Snapshot updated locally, skipping git push (other tracked files have unstaged changes)."
        exit 0
    }

    & git add -- records/seu-live-snapshot.json
    if ($LASTEXITCODE -ne 0) {
        Write-Log "git add failed with exit code $LASTEXITCODE."
        exit $LASTEXITCODE
    }
    $commitOut = & git commit -m "chore(sync): auto-update official seu.edu.bd notices, calendar & tuition" -- records/seu-live-snapshot.json 2>&1
    foreach ($line in $commitOut) {
        if ($line) { Write-Log "  $line" }
    }
    if ($LASTEXITCODE -ne 0) {
        Write-Log "git commit failed with exit code $LASTEXITCODE."
        exit $LASTEXITCODE
    }

    $pullOut = & git pull --rebase --autostash origin $branch 2>&1
    foreach ($line in $pullOut) {
        if ($line) { Write-Log "  $line" }
    }
    if ($LASTEXITCODE -ne 0) {
        Write-Log "git pull --rebase failed with exit code $LASTEXITCODE (commit saved locally)."
        exit $LASTEXITCODE
    }

    $pushOut = & git push origin $branch 2>&1
    foreach ($line in $pushOut) {
        if ($line) { Write-Log "  $line" }
    }
    if ($LASTEXITCODE -ne 0) {
        Write-Log "git push failed with exit code $LASTEXITCODE (commit saved locally)."
        exit $LASTEXITCODE
    }

    Write-Log "Auto-sync complete: committed and pushed updated snapshot to origin/$branch."
    exit 0
} catch {
    Write-Log "Unhandled error: $($_.Exception.Message)"
    exit 1
} finally {
    Remove-Item -Path $LockFile -Force -ErrorAction SilentlyContinue
}
