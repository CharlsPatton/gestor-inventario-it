FROM node:24-alpine

WORKDIR /app
ENV NODE_ENV=production \
    PORT=3001 \
    DATABASE_PATH=/data/inventory.sqlite

COPY docker/api/server.mjs ./server.mjs
COPY app/data/inventory-seed.json ./inventory-seed.json

RUN mkdir -p /data && chown -R node:node /app /data
USER node

EXPOSE 3001
VOLUME ["/data"]

CMD ["node", "server.mjs"]
