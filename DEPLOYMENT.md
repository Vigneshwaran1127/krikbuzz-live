# Deployment runbook

## Current status

The repository is public at [Vigneshwaran1127/krikbuzz-live](https://github.com/Vigneshwaran1127/krikbuzz-live). GitHub reported creation on 26 Dec 2026 at 20:53:52 UTC, equivalent to 27 Dec at 02:23:52 IST. No public application URL has been issued. The owner requested zero expenditure and will identify an existing always-on host. No paid billing was enabled. Do not submit the localhost URL.

## Host requirements

Use one existing persistent Linux machine or long-running container service with one writable local volume, HTTPS termination, WebSocket upgrades and automatic restart. A one-process SQLite app requires the same disk on each restart. A stateless function or a sleeping service does not meet the January 31 availability requirement. Keep the app up independently of the developer laptop.

- Render's selected workspace had no services at inspection. [Free Render](https://render.com/docs/free) sleeps after 15 idle minutes and does not support persistent disks. [Always-on Render pricing](https://render.com/hosting/rust) starts at US$7 per month. With [disk pricing](https://render.com/hosting/mysql) at US$0.25 per GB per month, 5 GB would bring the estimated base to US$8.25 monthly before tax, excess traffic or other usage. No order placed.
- [Railway pricing](https://docs.railway.com/reference/pricing/plans) includes a metered Hobby option and volume charges. A free allowance does not guarantee uninterrupted service or sufficient storage. No account credits were assumed.
- An existing authorized VM with sufficient space, TLS, backup capacity and remaining bandwidth avoids opening a new paid plan. Host choice, storage quota, public domain and uptime remain unverified.

## Configuration

Use a host secret manager or a private runtime file. The project ignores .env and .env.production. Never put a secret in a Vite variable, screenshot, command history or issue. Generate a persistent random signing value with a password manager or 48 cryptographically random bytes. Keep independent development and production secrets. A changed secret invalidates sessions.

| Variable                                           | Default and purpose                                                                                                                                                                                                                                |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| NODE_ENV                                           | development, test or production. Production requires HTTPS origin, explicit secret and file-backed database. Never serve with test settings                                                                                                        |
| PORT                                               | 3000. Production listens on all interfaces. Development listens on loopback                                                                                                                                                                        |
| DB_FILE                                            | data/krikbuzz.sqlite locally. Compose mounts /data/krikbuzz.sqlite. Directory must be writable by the Node user                                                                                                                                    |
| PUBLIC_ORIGIN                                      | Use the exact external origin without a trailing slash, including scheme and non-default port. Local example uses http://localhost:3000                                                                                                            |
| TRUST_PROXY_HOPS                                   | 0 unless an exact number of trusted reverse proxies exclusively fronts the process. Use 1 for the local single proxy example below                                                                                                                 |
| JWT_SECRET                                         | at least 32 characters. Unset local development generates a new secret on each launch                                                                                                                                                              |
| ADMIN_EMAIL, ADMIN_PASSWORD                        | optional pair. Unique admin email, strong password of 14–72 UTF-8 bytes. Startup creates or updates only an admin. A colliding existing fan blocks startup. Removing the pair does not remove an existing admin                                    |
| OVERS                                              | 1–20, default 20. Initializes a new ledger only. The saved match retains its limit                                                                                                                                                                 |
| TICK_MS                                            | 200–3000, default 2500. Keep the default margin for scheduling delays                                                                                                                                                                              |
| GEMINI_API_KEY                                     | server-only key for a confirmed free project. No key means chat unavailable, statistical answers and fallback commentary                                                                                                                           |
| GEMINI_MODEL                                       | gemini-3.1-flash-lite only. No paid fallback or model alias                                                                                                                                                                                        |
| AI_TIMEOUT_MS, AI_RETRIES                          | 5500 ms and one retry by default. Bounds of 500–15000 ms and 0–3 retries                                                                                                                                                                           |
| AI_RPM, AI_DAILY                                   | default 10 and 400. Hard configuration maxima 12 and 450. Lower values override these. Counts are local to one database                                                                                                                            |
| VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT | optional all-or-none Web Push settings. Generate a unique pair with the web-push library in a private environment and store the private half securely. Set subject to an operator-controlled mailto or HTTPS contact. Devices opt in under Profile |

## Deploy to an approved VM

1. Confirm an eligible host, public DNS and no new cost. Install Docker Engine with Compose or Node 24.14+ and npm. Fetch main from the public repository. Record the commit with `git rev-parse HEAD`. Use `npm ci`, `npm run check`, `npm test` and `npm run build` before release.
2. Create a private .env.production using the template and the real external origin. Configure the secret and key. This file is read by Compose, not built into the image. For direct Node startup use an injected environment or an ignored .env with NODE_ENV=production.
3. From the repository root run `docker compose up -d --build`. Inspect `docker compose ps` and `docker compose logs --tail=60 krikbuzz`. The Dockerfile runs as node and includes an HTTP health check. Compose binds only 127.0.0.1:3000 and keeps the named ledger volume. Native alternative is a single supervised `npm start` with persistent working directory. Do not enable clustered workers.
4. Point the existing TLS reverse proxy at 127.0.0.1:3000, preserve Host, forward scheme, overwrite untrusted forwarded IP headers at the edge, allow WebSocket upgrade and give idle connections more than 20 seconds. Expose only the TLS endpoint and the certificate renewal path as needed. With an existing Caddy installation, replace the reserved example hostname here.

```caddy
match.example.org {
  reverse_proxy 127.0.0.1:3000
}
```

5. Run `npm run smoke -- https://match.example.org`, then `npm run load -- https://match.example.org` against the real approved URL. Only the first script checks cadence. Keep clocks synchronized. Check an incognito signup, login, mobile layouts, predictions, fan rejection at simulate, moderation, Ask and commentary. Confirm continuous seq after a safe restart and idle period. Document the actual URL and measurements in TEST_REPORT.md. The target scripts do not create accounts or send messages.
6. Keep the release and data online through 31 January 2027. Monitor health, provider failures, daily calls, queue age, disk free space, failed upgrades and bandwidth. Set externally managed alerts on the approved host. No uptime monitor is currently provisioned.

## Capacity and quota

At 2.5 seconds per ball there are 34,560 deliveries/day or about 1.244 million in 36 days. A local sample of 5,000 pending deliveries used about 674 SQLite bytes per delivery including then-current indexes. That is roughly 0.84 GB for balls alone. Actual storage changes with data and indexes. Budget at least 5 GB initially plus separately stored backups. Recalculate from actual file and WAL growth and watch the available quota. No historical ball deletion is scheduled. Avoid live copies of the main file alone. Use a consistent filesystem snapshot including WAL or stop the process and back up the complete volume, then test restore on a separate volume. Never remove the only volume during an upgrade.

On 27 Dec IST, both accessible [AI Studio projects](https://aistudio.google.com/rate-limit) showed a free tier with 15 requests/minute, 250,000 input tokens/minute and 500 requests/day for this model. Recheck before deployment. [Google's limits](https://ai.google.dev/gemini-api/docs/rate-limits) can change and are shared by project. [Free input and output](https://ai.google.dev/gemini-api/docs/pricing#gemini-3.1-flash-lite) require a free project. The app cannot determine billing tier from a key. Keep paid billing off. The free tier may process inputs for product improvement. Never include personal secrets in chat.

A distinct request per ball would exceed even the observed daily allowance in about 21 minutes. The phrase cache can cover the nine supported outcomes using verified name-independent lines. No unrelated statistic enters that cache. There may be hundreds of innings summaries per day. Summary and Ask calls share the non-priority allowance with uncached commentary. Moderation has priority headroom. A 429 triggers a 60-second cooldown. If quota runs out, chat fails closed, Ask stays factual and non-AI output is marked. Separate databases and explicit smoke tests do not share counters. Run only one live environment against a project when approaching limits.

## Recovery and troubleshooting

- For a locked database, locate the existing owner and gracefully shut it down. Do not delete the database, WAL or locks. A deployment with overlapping replicas can fail until the prior instance releases the file.
- For a stalled score check health, free disk, write access and service logs. The next timer retries a failed transaction. A persistent failure requires intervention. SIGTERM and SIGINT stop timers, terminate sockets, drain HTTP and close storage.
- For socket 400 or request 403 check exact origin, scheme, proxy headers and cursor against the current match. For chat 503 check quota, API access, timeout and server configuration. Admin health shows aggregate counts without secret values.
- Restore with a compatible release and ledger backup. A stale backup loses later commits, so test recovery and avoid replacing a newer ledger. No automatic cross-host failover is implemented.
- Client sessions are stored locally for refresh persistence. Use a dedicated browser profile on shared devices and sign out. No account recovery, token revocation list, email verification or distributed throttling is implemented. Only Apple, Mozilla and FCM push endpoints in the allowlist are accepted. Actual device notification delivery requires a compatible subscription.
