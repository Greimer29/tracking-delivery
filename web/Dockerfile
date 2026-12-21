FROM node:24-alpine AS build
WORKDIR /app
# Sin .env obligatorio: por defecto la web usa el mismo origen y nginx
# proxya /api/ y /ws/ hacia la API local (ver web/nginx.conf).
ARG VITE_API_BASE_URL=
ARG VITE_GOOGLE_MAPS_API_KEY=
ARG VITE_PUBLIC_TRACKING_WS_URL=
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
ENV VITE_GOOGLE_MAPS_API_KEY=$VITE_GOOGLE_MAPS_API_KEY
ENV VITE_PUBLIC_TRACKING_WS_URL=$VITE_PUBLIC_TRACKING_WS_URL
COPY web/package*.json ./web/
RUN cd web && npm ci
COPY web ./web
RUN cd web && npm run build

FROM nginx:1.27-alpine AS runner
COPY web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/web/dist /usr/share/nginx/html
EXPOSE 80
