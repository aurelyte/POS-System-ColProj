FROM node:18-alpine

WORKDIR /app

# Install dependencies first (layer caching)
COPY package*.json ./
RUN npm ci --omit=dev --no-audit && npm ls --omit=dev --depth=0

# Copy source code
COPY . .

EXPOSE 5000

CMD ["node", "server.js"]
