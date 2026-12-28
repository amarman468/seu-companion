# Silent background auto-sync runner for SEU Companion (Windows Task Scheduler).
# Runs from your Dhaka network where seu.edu.bd responds with HTTP 200:
#   1. Fetches live Notices, Trimester + Bi-Semester Calendar, and Tuition from seu.edu.bd.
#   2. If CRON_SECRET is set in .env, pushes straight to Production Postgres + busts Vercel ISR.
#   3. Updates local Postgres + records/seu-live-snapshot.json (only if real content changed).
#   4. Git commit & push is strictly opt-in via `-CommitSnapshot` (default: disabled), and refuses
#      to push if local master/main is ahead of origin with unrelated commits.

param(
    [switch]$CommitSnapshot = $false
)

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

# Acquire an exclusive OS-level file lock so concurrent scheduled runs cannot race
$LockHandle = $null
try {
    $LockHandle = [System.IO.File]::Open(
        $LockFile,
        [System.IO.FileMode]::OpenOrCreate,
        [System.IO.FileAccess]::ReadWrite,
        [System.IO.FileShare]::None
    )
    $pidBytes = [System.Text.Encoding]::UTF8.GetBytes("$PID`n")
    $LockHandle.SetLength(0)
    $LockHandle.Write($pidBytes, 0, $pidBytes.Length)
    $LockHandle.Flush()
} catch [System.IO.IOException] {
    Write-Log "Another auto-sync instance holds the lock ($LockFile); skipping."
    exit 0
}

try {
    # Keep log file compact (~500 lines max)
    if (Test-Path $LogFile) {
        $lines = Get-Content -Path $LogFile -ErrorAction SilentlyContinue
        if ($lines -and $lines.Count -gt 500) {
            $lines | Select-Object -Last 300 | Set-Content -Path $LogFile -Encoding UTF8
        }
    }

    Write-Log "Starting SEU Companion auto-sync..."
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
        Write-Log "Auto-sync complete (no snapshot changes)."
        exit 0
    }

    if (-not $CommitSnapshot) {
        Write-Log "Auto-sync complete (snapshot updated locally; pass -CommitSnapshot to opt into git commit/push)."
        exit 0
    }

    # Safety guards: only auto-commit/push if on master/main with clean tree and zero unrelated ahead commits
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

    & git fetch origin $branch --quiet 2>$null
    if ($LASTEXITCODE -ne 0) {
        Write-Log "git fetch origin $branch failed; refusing to auto-commit/push."
        exit 0
    }
    $aheadRaw = & git rev-list --count "origin/$branch..HEAD" 2>$null
    if ($LASTEXITCODE -ne 0) {
        Write-Log "Could not check commits ahead of origin/$branch; refusing to auto-commit/push."
        exit 0
    }
    $aheadCount = 0
    [void][int]::TryParse(([string]$aheadRaw).Trim(), [ref]$aheadCount)
    if ($aheadCount -gt 0) {
        Write-Log "Local '$branch' is ahead of origin/$branch by $aheadCount unpushed commit(s); refusing to push unrelated commits."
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

    $postRebaseAheadRaw = & git rev-list --count "origin/$branch..HEAD" 2>$null
    $postRebaseAhead = 0
    [void][int]::TryParse(([string]$postRebaseAheadRaw).Trim(), [ref]$postRebaseAhead)
    if ($LASTEXITCODE -ne 0 -or $postRebaseAhead -ne 1) {
        Write-Log "Expected exactly 1 snapshot commit ahead of origin/$branch after rebase (found $postRebaseAhead); refusing to push."
        exit 0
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
    if ($null -ne $LockHandle) {
        try { $LockHandle.Close() } catch {}
        try { $LockHandle.Dispose() } catch {}
    }
    Remove-Item -Path $LockFile -Force -ErrorAction SilentlyContinue
}
