# syntax=docker/dockerfile:1

FROM node:22-alpine

# su-exec permet de démarrer en root (pour préparer le disque de secours)
# puis d’exécuter l’application avec l’utilisateur « node ».
# postgresql-client fournit pg_dump / pg_restore pour les sauvegardes.
# La version de pg_dump doit être >= celle du serveur (Neon PostgreSQL 18).
RUN apk add --no-cache su-exec postgresql-client \
 && pg_dump --version

WORKDIR /app

ENV NODE_ENV=production \
    PORT=3000 \
    UPLOAD_DIR=/data/uploads

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Le CSS, les polices, les icônes et les visuels sont versionnés :
# aucune étape de build supplémentaire n’est nécessaire.
COPY . .

RUN mkdir -p /data/uploads \
 && chown -R node:node /data /app \
 && chmod +x /app/docker-entrypoint.sh

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["/app/docker-entrypoint.sh"]
CMD ["node", "--disable-warning=ExperimentalWarning", "server.js"]
