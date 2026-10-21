FROM node:14-alpine

WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json ./
RUN npm ci --only=production --ignore-scripts

COPY src ./src

EXPOSE 8080
USER node
CMD ["node", "src/server.js", "--port", "8080"]
