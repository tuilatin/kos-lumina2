# Multi-stage build for kos-lumina Web (Vite + React).
# Stage 1: install deps + build static assets
FROM node:22-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci

COPY . .

# `VITE_*` env vars are baked at build time. Pass them via --build-arg.
ARG VITE_API_BASE_URL
ARG VITE_GOOGLE_CLIENT_ID
ARG VITE_ALLOWED_LOGIN_DOMAIN
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
ENV VITE_GOOGLE_CLIENT_ID=${VITE_GOOGLE_CLIENT_ID}
ENV VITE_ALLOWED_LOGIN_DOMAIN=${VITE_ALLOWED_LOGIN_DOMAIN}

RUN npm run build

# Stage 2: serve static via nginx
FROM nginx:1.27-alpine AS runtime

# SPA fallback — every unmatched route → index.html so React Router works.
RUN printf '%s\n' \
    'server {' \
    '  listen 80;' \
    '  root /usr/share/nginx/html;' \
    '  index index.html;' \
    '  location = /sw.js {' \
    '    try_files $uri =404;' \
    '    add_header Cache-Control "no-store" always;' \
    '  }' \
    '  location = /manifest.webmanifest {' \
    '    try_files $uri =404;' \
    '    default_type application/manifest+json;' \
    '    add_header Cache-Control "no-cache" always;' \
    '  }' \
    '  location / {' \
    '    try_files $uri $uri/ /index.html;' \
    '  }' \
    '  location ~* \\.(js|css|png|jpg|jpeg|gif|svg|woff2?)$ {' \
    '    expires 7d;' \
    '    add_header Cache-Control "public, immutable";' \
    '  }' \
    '}' > /etc/nginx/conf.d/default.conf

COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
