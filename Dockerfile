# ---------- build ----------
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# ---------- execução ----------
FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    DATABASE_PATH=/data/advento.db \
    APP_TZ=Europe/Lisbon \
    ALLOWED_EMAIL_DOMAINS=datacolab.pt
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY --from=build /app/build ./build
# A base de dados vive num volume: sobrevive a atualizações e reinícios.
RUN mkdir -p /data
VOLUME ["/data"]
EXPOSE 3000
CMD ["node", "build/index.js"]
