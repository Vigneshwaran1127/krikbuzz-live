# Competition shutdown

Keep the public site and repository available through the entire day on **31 January 2027**. Wait for judging to finish. If the closing time zone is unknown, leave it up through the end of January 31 UTC or any later organizer requirement. These are manual instructions. No destruction or billing change is scheduled.

## 1. Preserve a recovery copy

1. Sign in to Oracle Cloud, select the Phoenix region and identify the dedicated Krikbuzz VM using the live hostname and matching address. Confirm which boot volume and network resources belong exclusively to this project. Keep the operator SSH key and host pin until recovery is complete.
2. Follow [backup and restore](DEPLOYMENT.md) to request a fresh online snapshot. Confirm the new completion log and download a protected copy. Verify the checksum, SQLite quick_check, sequence and delivery count before proceeding.
3. Record the running release and any results needed for the interview. Keep only redacted evidence. Never attach the database or environment files to the public repository.

## 2. Stop the service and capture the last writes

After the availability window, stop new traffic on this dedicated host, then give the Node process time for graceful SIGTERM shutdown. An explicit systemd stop suppresses the restart policy.

```sh
sudo systemctl disable --now caddy
sudo systemctl disable --now krikbuzz
systemctl is-active krikbuzz caddy
sudo journalctl -u krikbuzz -n 10 --no-pager
```

Both units should be inactive. If shutdown failed, investigate before removing anything. For a final snapshot including writes after step 1, run this on the stopped VM. The source opens read-only. Stop if the database is missing.

```sh
sudo -u krikbuzz python3 - <<'PY'
import os, sqlite3
from pathlib import Path
os.umask(0o077)
root = Path('/var/lib/krikbuzz')
source = sqlite3.connect((root/'demo.sqlite').as_uri()+'?mode=ro', uri=True)
temp = root/'backups'/'final.sqlite'
if temp.exists():
    raise RuntimeError('Inspect the previous final copy before continuing')
target = sqlite3.connect(temp)
source.backup(target)
assert target.execute('pragma quick_check').fetchone()[0] == 'ok'
row = target.execute("select json_extract(state,'$.seq'),(select max(seq) from balls),(select count(*) from balls) from matches").fetchone()
assert row[0] == row[1] == row[2]
print('Final verified sequence', row[0])
target.close()
source.close()
temp.replace(root/'backups'/'latest.sqlite')
PY
```

Use the same Windows backup helper again. Verify the downloaded sequence equals the final value. If the shutdown was premature, re-enable both units with `sudo systemctl enable --now krikbuzz caddy`, then check public health and delivery before doing anything else.

## 3. Retire credentials and resources

- In [AI Studio](https://aistudio.google.com/apikey) identify the key used by this service. Revoke a dedicated key. If shared with another app, migrate that use safely before revocation. Keep paid billing disabled. Retire the production JWT signing secret, generated admin credentials and any dedicated push keys. End temporary cloud sessions.
- After explicit owner confirmation and backup verification, terminate only the dedicated instance in Oracle Compute. Delete its dedicated boot volume as part of termination or separately in Block Storage. Check for retained volumes, volume backups, snapshots, reserved addresses and any later-created resources. Remove only confirmed project resources. A stopped instance can still retain storage.
- After the interface is gone, remove the dedicated subnet, custom route and security resources, internet gateway and VCN in dependency order. The wildcard DNS name points to the IP and can outlive this VM. Retire the link, remove it from active promotion, and clear its browser site data, service worker and notification permissions. Keep the repository public for review unless the owner decides otherwise.
- Check Oracle Billing and Cost Management across regions and the Google project's billing and API usage. Check again after reporting catches up. No paid hosting subscription, purchased domain or paid AI plan was needed for this release.
- Once recovery and review are complete, remove private cloud and local snapshots, personal data, test credentials in .tmp, the production environment copy and dedicated SSH identity and pin. Preserve unrelated local settings and keys. Confirm that no monitoring task or scheduled deployment can recreate resources.
