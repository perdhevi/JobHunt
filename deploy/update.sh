#!/usr/bin/env bash
# Deploys the latest main on the VPS: pulls, keeps the running image as
# jobhunt:previous for a rollback, builds an image stamped with the commit,
# restarts only jobhunt, and waits for it to be healthy. See DEPLOYMENT.md.
#   bash ~/jobhunt/deploy/update.sh
set -euo pipefail
cd "$(dirname "$0")/.."

git pull --ff-only
export JOBHUNT_COMMIT="$(git rev-parse --short HEAD)"
export JOBHUNT_BUILT="$(date -u +%F)"
echo "Deploying $JOBHUNT_COMMIT: $(git log -1 --format=%s)"

cd deploy
if docker image inspect jobhunt:local >/dev/null 2>&1; then
  docker tag jobhunt:local jobhunt:previous
fi
docker compose build --pull jobhunt
docker compose up -d --no-deps jobhunt

printf 'Waiting for jobhunt to be healthy'
for _ in $(seq 1 30); do
  state="$(docker inspect -f '{{.State.Health.Status}}' "$(docker compose ps -q jobhunt)" 2>/dev/null || true)"
  if [ "$state" = healthy ]; then
    echo
    docker compose exec -T jobhunt jobhunt version
    exit 0
  fi
  printf '.'
  sleep 3
done
echo
echo "jobhunt isn't healthy after 90 seconds. Its log:" >&2
docker compose logs --tail 40 jobhunt >&2
exit 1
