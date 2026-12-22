FROM node:24-alpine AS build
WORKDIR /app
# Sin .env obligatorio: por defecto la web usa el mismo origen y nginx
# proxya /api/ y /ws/ hacia la API local (ver web/nginx.conf).
ARG VITE_API_URL=
ARG VITE_PUBLIC_TRACKING_WS_URL=
ARG VITE_MAP_STYLE_URL=
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_PUBLIC_TRACKING_WS_URL=$VITE_PUBLIC_TRACKING_WS_URL
ENV VITE_MAP_STYLE_URL=$VITE_MAP_STYLE_URL
# Workspaces npm: manifests de raíz + api + web para resolver el lockfile.
COPY package.json package-lock.json ./
COPY api/package.json ./api/
COPY web/package.json ./web/
RUN npm ci --workspace=web --include-workspace-root=false
COPY web ./web
RUN npm run build --workspace=web

FROM nginx:1.27-alpine AS runner
ENV PORT=80
ENV API_UPSTREAM=http://api:3333
ENV NGINX_ENVSUBST_FILTER=^(PORT|API_UPSTREAM)$
COPY web/nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=build /app/web/dist/spa /usr/share/nginx/html
EXPOSE 80
