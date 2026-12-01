#!/bin/sh
# Prépare le disque persistant puis exécute l’application en tant que « node ».
set -e

if [ "$(id -u)" = "0" ]; then
  mkdir -p "$DATA_DIR" "$UPLOAD_DIR"
  chown -R node:node "$DATA_DIR" "$UPLOAD_DIR" 2>/dev/null || true

  # SEED_ON_BOOT=1 insère les données de démonstration si la base est vide.
  if [ "${SEED_ON_BOOT:-0}" = "1" ]; then
    su-exec node:node node --disable-warning=ExperimentalWarning src/seed.js || true
  fi

  exec su-exec node:node "$@"
fi

exec "$@"
