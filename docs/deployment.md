# Deployment Base (Docker + Railway + DockerHub)

## Servicios

- `tracking-api`: publico en Railway (HTTPS).
- `tracking-web`: interno o Railway segun politica.
- `tracking-integrator`: interno, conecta SQL Server -> MySQL tracking.

## Flujo CI/CD

1. Push o merge a `main`.
2. GitHub Actions valida estructura e instala dependencias.
3. Se construyen imagenes Docker (`api`, `web`, `integrator`).
4. Se publican en DockerHub (`latest` y `sha`).
5. Se dispara deploy de Railway con `RAILWAY_DEPLOY_HOOK_API`.

## Secrets requeridos en GitHub

- `DOCKERHUB_USERNAME`
- `DOCKERHUB_TOKEN`
- `RAILWAY_DEPLOY_HOOK_API`

## Despliegue interno del integrador

1. Copiar `integrator/.env.example` a `integrator/.env`.
2. Configurar credenciales de SQL Server y MySQL.
3. Ejecutar:
   - `docker compose -f docker-compose.internal.yml up -d --build`

## Seguridad minima

- SQL Server corporativo nunca expuesto a Internet.
- Usuario SQL Server con permisos de solo lectura.
- Usuario MySQL tracking con permisos minimos necesarios.
- JWT corto + rate limiting.
- Rotacion periodica de secretos.
