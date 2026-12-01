#!/usr/bin/env bash
# Expose Art’reo publiquement en HTTPS depuis cette machine (Termux, VPS, PC)
# grâce à un tunnel Cloudflare rapide. Aucun compte n’est nécessaire.
#
#   ./scripts/dev-tunnel.sh            # port 3000
#   PORT=8080 ./scripts/dev-tunnel.sh  # autre port
#
# L’URL change à chaque démarrage. Pour une adresse stable et un vrai domaine,
# crée un tunnel nommé : https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/

set -euo pipefail

if ! command -v cloudflared >/dev/null 2>&1; then
  echo "cloudflared est requis." >&2
  echo "  Termux : pkg install cloudflared" >&2
  echo "  Autres : https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/" >&2
  exit 1
fi

PORT="${PORT:-3000}"
LOG="$(mktemp)"

cleanup() {
  [ -n "${APP_PID:-}" ] && kill "$APP_PID" 2>/dev/null || true
  [ -n "${TUNNEL_PID:-}" ] && kill "$TUNNEL_PID" 2>/dev/null || true
  rm -f "$LOG"
}
trap cleanup EXIT INT TERM

cloudflared tunnel --url "http://localhost:$PORT" --no-autoupdate >"$LOG" 2>&1 &
TUNNEL_PID=$!

URL=""
for _ in $(seq 1 40); do
  URL="$(grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' "$LOG" | head -1 || true)"
  [ -n "$URL" ] && break
  sleep 0.5
done

if [ -z "$URL" ]; then
  echo "Le tunnel n’a pas démarré :" >&2
  cat "$LOG" >&2
  exit 1
fi

echo ""
echo "  URL publique : $URL"
echo "  (Ctrl+C pour fermer le tunnel et le serveur)"
echo ""

SITE_URL="$URL" PORT="$PORT" node --disable-warning=ExperimentalWarning server.js &
APP_PID=$!

wait "$APP_PID"
