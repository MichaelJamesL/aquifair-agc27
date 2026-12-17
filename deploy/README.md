# Staging

<https://aquifair-staging.michaeliman.xyz> runs on a small VPS. Every push to `develop` runs
[`staging.yml`](../.github/workflows/staging.yml): tests, build, then an SSH call tells the server to fetch and build that commit.
The server keeps the last three releases and returns to the previous one if the new one is not healthy.

| On the server | What |
|---|---|
| `/opt/aquifair/current` | link to the live release in `/opt/aquifair/releases` |
| `/opt/aquifair/bin/deploy` | [`deploy.sh`](deploy.sh), the only command the CI key can run |
| `/etc/aquifair/api.env` | database URL and settings (not in git) |
| `/etc/cloudflared/aquifair-staging.yml` | tunnel: `/api/*` goes to port 8010, the rest to 3010 |
| `aquifair-api`, `aquifair-web`, `aquifair-tunnel` | systemd services; logs with `journalctl -u <name>` |

Changes to `deploy.sh` and the service files are not deployed by CI. Copy them to the server by hand.

The workflow needs four secrets in the `staging` environment: `STAGING_SSH_KEY`, `STAGING_KNOWN_HOSTS`,
`STAGING_HOST` and `STAGING_PORT`.
