FROM node:24-alpine AS build
WORKDIR /game
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev
FROM node:24-alpine
WORKDIR /game
ENV NODE_ENV=production PORT=8080
COPY --from=build /game/dist ./dist
COPY --from=build /game/node_modules ./node_modules
COPY shared ./shared
COPY server.mjs package.json ./
USER node
EXPOSE 8080
CMD ["node","server.mjs"]
