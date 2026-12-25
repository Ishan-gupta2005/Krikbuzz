FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production

# Dependencies first, so a code change does not reinstall them.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY shared ./shared
COPY server/src ./server/src

USER node
EXPOSE 3000
# Node 24 runs TypeScript directly by removing the types, so there is no server build step.
CMD ["node", "server/src/index.ts"]
