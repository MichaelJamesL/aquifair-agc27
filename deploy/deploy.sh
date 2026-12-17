#!/usr/bin/env bash
# Installed as /opt/aquifair/bin/deploy (root owned) and run by the CI key as its forced command.
# Fetches one commit of the public repo, builds it, switches to it, and switches back if it is not healthy.
set -euo pipefail

sha="${SSH_ORIGINAL_COMMAND:-}"
[[ $sha =~ ^[0-9a-f]{40}$ ]] || { echo "usage: <40-character commit sha>" >&2; exit 2; }

root=/opt/aquifair
export PATH="$root/bin:$root/node/bin:/usr/bin:/bin" UV_PYTHON=/usr/bin/python3.12
exec 9> "$root/releases/.lock"
flock 9

release="$root/releases/$(date +%Y%m%d%H%M%S)-${sha:0:12}"
previous="$(readlink "$root/current" || true)"
mkdir "$release"
trap '[[ $(readlink "$root/current") == "$release" ]] || rm -rf "$release"' EXIT

cd "$release"
curl -fsSL --retry 3 "https://codeload.github.com/MichaelJamesL/aquifair-agc27/tar.gz/$sha" |
  tar xz --strip-components=1 --wildcards '*/apps/backend' '*/apps/web'

cd "$release/apps/web"
export NEXT_PUBLIC_API_URL=https://aquifair-staging.michaeliman.xyz/api/v1 NEXT_TELEMETRY_DISABLED=1
npm ci --no-audit --no-fund --loglevel=error
npm run build
cp -r .next/static .next/standalone/.next/static
cp -r public .next/standalone/public
mv .next/standalone "$release/web"
mv "$release/apps/backend" "$release/api"
rm -rf "$release/apps"

cd "$release/api"
uv sync --frozen --no-dev --quiet
set -a
# shellcheck source=/dev/null
. /etc/aquifair/api.env
set +a
.venv/bin/alembic upgrade head

switch() {
  ln -sfn "$1" "$root/current"
  sudo /usr/bin/systemctl restart aquifair-api aquifair-web
}
healthy() {
  for _ in $(seq 30); do
    curl -fs -o /dev/null http://127.0.0.1:8010/health && curl -fs -o /dev/null http://127.0.0.1:3010/pipes && return
    sleep 1
  done
  return 1
}

switch "$release"
if ! healthy; then
  echo "release $sha is not healthy" >&2
  if [[ -n $previous ]]; then
    switch "$previous"
    echo "back on $previous" >&2
  fi
  exit 1
fi
find "$root/releases" -mindepth 1 -maxdepth 1 -type d | sort -r | tail -n +4 | xargs -r rm -rf
echo "live: $(basename "$release")"
