# Универсальный образ — подойдёт для Railway, Fly.io, Google Cloud Run и т.п.
FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev
COPY . .
EXPOSE 3000
CMD ["npm", "start"]
