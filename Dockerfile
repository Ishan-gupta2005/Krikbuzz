# 1. Build the web app into static files.
FROM node:24-alpine AS web
WORKDIR /app
COPY package.json package-lock.json tsconfig.json ./
RUN npm ci
COPY shared ./shared
COPY web ./web
RUN npm run build

# 2. The server, with only the packages it needs to run.
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY shared ./shared
COPY server/src ./server/src
COPY --from=web /app/web/dist ./web/dist

USER node
EXPOSE 3000
# Node 24 runs TypeScript directly by removing the types, so the server has no build step.
CMD ["node", "server/src/index.ts"]
