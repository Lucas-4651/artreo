#!/bin/sh
# Prépare le dossier local des images (secours) puis exécute l’application en tant que « node ».
# PostgreSQL est externe (DATABASE_URL) ; avec S3_BUCKET + AWS_*, les images
# vont dans Neon Object Storage et ce dossier n’est pas utilisé.
set -e

if [ "$(id -u)" = "0" ]; then
  mkdir -p "$UPLOAD_DIR"
  chown -R node:node "$UPLOAD_DIR" 2>/dev/null || true

  # SEED_ON_BOOT=1 insère les données de démonstration si la base est vide.
  if [ "${SEED_ON_BOOT:-0}" = "1" ]; then
    su-exec node:node node --disable-warning=ExperimentalWarning src/seed.js
  fi

  exec su-exec node:node "$@"
fi

exec "$@"
