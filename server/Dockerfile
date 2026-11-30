FROM node:22-bookworm-slim

# Prisma потребує openssl, а запити до IGDB і пошти потребують сертифікатів
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Dev-залежності потрібні, бо команди prisma, seed та import:games виконуються в контейнері
COPY package*.json ./
RUN npm ci --include=dev

COPY prisma ./prisma
RUN npx prisma generate

COPY . .

ENV NODE_ENV=production

# Каталог завантажень належить користувачу node, під яким працює сервер
RUN mkdir -p /data/uploads && chown -R node:node /app /data

USER node

EXPOSE 3000

# Структура бази створюється з schema.prisma. Команда без --accept-data-loss
# зупиниться, якщо зміна схеми могла б видалити дані
CMD ["sh", "-c", "npx prisma db push && node src/server.js"]