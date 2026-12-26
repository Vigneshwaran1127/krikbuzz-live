#requires -Version 7.4
# Copy an already completed SQLite online backup from the dedicated VM.
# SSH host key pinning and binary-safe redirection are required.
param(
    [Parameter(Mandatory)][string]$IdentityFile,
    [Parameter(Mandatory)][string]$Remote
)
$ErrorActionPreference = 'Stop'
if (-not $IsWindows) { throw 'This helper uses Windows file permissions.' }
$identity = (Resolve-Path -LiteralPath $IdentityFile).Path
$pin = (Resolve-Path -LiteralPath "$identity.known_hosts").Path
$sshOptions = @('-o','ConnectTimeout=15','-o','BatchMode=yes','-o','IdentitiesOnly=yes','-o',"UserKnownHostsFile=$pin",'-o','StrictHostKeyChecking=yes','-i',$identity)
$parent = Join-Path $PSScriptRoot '../.tmp'
$folder = Join-Path $parent ('snapshot-' + (Get-Date -Format yyyyMMdd-HHmmss))
New-Item -ItemType Directory -Path $folder -ErrorAction Stop | Out-Null
$sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
icacls.exe $folder '/inheritance:r' '/grant:r' ("*" + $sid + ':(OI)(CI)F') | Out-Null
if ($LASTEXITCODE) { throw 'Cannot restrict the backup directory.' }
$copy = Join-Path $folder 'latest.sqlite'
$source = '/var/lib/krikbuzz/backups/latest.sqlite'
$hash = ssh.exe @sshOptions $Remote "sudo -n sha256sum $source"
if ($LASTEXITCODE -or $hash -notmatch '^[0-9a-f]{64} ') { throw 'Cannot identify remote snapshot.' }
# PowerShell 7.4+ preserves the native byte stream here.
ssh.exe @sshOptions $Remote "sudo -n cat $source" > $copy
if ($LASTEXITCODE -or (Get-FileHash -LiteralPath $copy).Hash -ne $hash.Split(' ')[0]) {
    throw 'Incomplete or changed snapshot. Do not restore this copy.'
}
node --input-type=module -e '
import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
const db = new DatabaseSync(process.argv[1], { readOnly:true });
assert.equal(db.prepare("PRAGMA quick_check").get().quick_check, "ok");
const seq = JSON.parse(db.prepare("SELECT state FROM matches").get().state).seq;
const history = db.prepare("SELECT max(seq) AS last, count(*) AS total FROM balls").get();
assert.equal(seq, history.last);
assert.equal(seq, history.total);
db.close();
console.log("Snapshot checksum and SQLite check passed through delivery", seq);
' $copy
if ($LASTEXITCODE) { throw 'Snapshot did not pass integrity checks.' }
Write-Output $copy
