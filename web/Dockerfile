FROM node:20-alpine AS build
WORKDIR /app
# No definir ENV VITE_* vacías: Vite prioriza process.env sobre web/.env y dejaría la clave del mapa en blanco.
ARG VITE_API_BASE_URL=https://lobo-go-api-production.up.railway.app
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
COPY web/package*.json ./web/
RUN cd web && npm install
COPY web ./web
RUN test -f web/.env && grep -q '^VITE_GOOGLE_MAPS_API_KEY=.' web/.env || (echo 'ERROR: web/.env falta o VITE_GOOGLE_MAPS_API_KEY vacío (necesario para el build del mapa).' && exit 1)
RUN cd web && npm run build

FROM nginx:1.27-alpine AS runner
COPY web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/web/dist /usr/share/nginx/html
EXPOSE 80
