FROM node:22-bookworm-slim AS build

WORKDIR /app

COPY package*.json ./
# Для збірки Vite скрипти встановлення пакетів не потрібні
RUN npm ci --ignore-scripts

COPY . .

# Адреса API вбудовується в збірку, тому передається як аргумент
ARG VITE_API_URL
ENV VITE_API_URL=$VITE_API_URL

RUN npm run build

FROM caddy:2-alpine

COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv