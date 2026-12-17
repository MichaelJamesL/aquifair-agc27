#!/usr/bin/env bash
# Installed as /opt/aquifair/bin/deploy (root owned) and run by the CI key as its forced command.
# Fetches the release that CI built (api/, web/), switches to it, and switches back if it is not healthy.
# The GitHub token for the download comes on stdin.
set -euo pipefail

[[ ${SSH_ORIGINAL_COMMAND:-} =~ ^([0-9a-f]{40})\ ([0-9]{1,20})$ ]] || { echo "usage: <commit sha> <artifact id> < token" >&2; exit 2; }
sha="${BASH_REMATCH[1]}"
artifact="${BASH_REMATCH[2]}"
read -r token

root=/opt/aquifair
export PATH="$root/bin:/usr/bin:/bin" UV_PYTHON=/usr/bin/python3.12
exec 9> "$root/releases/.lock"
flock 9

release="$root/releases/$(date +%Y%m%d%H%M%S)-${sha:0:12}"
previous="$(readlink "$root/current" || true)"
mkdir "$release"
trap '[[ $(readlink "$root/current") == "$release" ]] || rm -rf "$release"' EXIT

cd "$release"
printf 'header = "Authorization: Bearer %s"\n' "$token" | curl -fsSL --retry 3 -K - -o bundle.zip \
  "https://api.github.com/repos/MichaelJamesL/aquifair-agc27/actions/artifacts/$artifact/zip"
python3 -m zipfile -e bundle.zip .
tar xzf release.tgz
rm bundle.zip release.tgz
cd api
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
