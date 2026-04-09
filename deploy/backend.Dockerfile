FROM node:20-bookworm-slim

WORKDIR /app

COPY package.json package-lock.json ./
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json

RUN npm ci --omit=dev

COPY backend backend

WORKDIR /app/backend

ENV NODE_ENV=production
EXPOSE 4001

CMD ["node", "src/server.js"]
