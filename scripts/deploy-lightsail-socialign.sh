#!/usr/bin/env bash
set -eu

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
STATE="$ROOT/infra/lightsail-platform.state.json"
KEY="$(node -pe "JSON.parse(require('fs').readFileSync('$STATE','utf8')).sshPrivateKeyPath")"
HOST="$(node -pe "JSON.parse(require('fs').readFileSync('$STATE','utf8')).staticIpAddress")"
IMAGE="$(node -pe "JSON.parse(require('fs').readFileSync('$STATE','utf8')).ecrRepositoryUri"):latest"
AWS_PROFILE="${LIGHTSAIL_AWS_PROFILE:-personal}"
AWS_REGION="${AWS_REGION:-us-east-1}"

export AWS_PROFILE AWS_REGION

aws ecr get-login-password --region "$AWS_REGION" | docker login --username AWS --password-stdin "${IMAGE%%/*}"

docker build --platform linux/amd64 -t "$IMAGE" "$ROOT"
docker push "$IMAGE"

rsync -avz --exclude '.ssh' -e "ssh -i $ROOT/$KEY" \
  "$ROOT/infra/lightsail-platform/" "ubuntu@$HOST:/opt/edge-app-platform/"

if [[ -f /tmp/socialign-production.env ]]; then
  scp -i "$ROOT/$KEY" /tmp/socialign-production.env "ubuntu@$HOST:/opt/edge-app-platform/apps/socialign.env"
fi

ECR_PASSWORD="$(aws ecr get-login-password --region "$AWS_REGION")"
ssh -i "$ROOT/$KEY" "ubuntu@$HOST" "set -eu
echo '$ECR_PASSWORD' | sudo docker login --username AWS --password-stdin '${IMAGE%%/*}'
cd /opt/edge-app-platform
sudo SOCIALIGN_IMAGE='$IMAGE' docker compose pull socialign
sudo SOCIALIGN_IMAGE='$IMAGE' docker compose up -d
sudo docker ps
curl -fsS http://127.0.0.1/health
"

echo "Deployed $IMAGE to http://$HOST"
