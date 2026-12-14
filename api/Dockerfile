FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY prisma ./prisma
COPY src ./src
RUN npx prisma generate && npm run build
COPY src/templates ./dist/templates
ENV NODE_ENV=development
EXPOSE 4000
CMD ["node", "dist/index.js"]
