# FASE A: Tracking GPS Foreground — Reporte

> **Nota (Fase 0, 2026-12-21):** reporte histórico de la Fase A, validada en
> su momento contra el backend desplegado. Hoy el desarrollo es 100% local
> (ver `README.md` y `ARCHITECTURE.md`); Railway no se toca en esta fase.

**Estado:** Completada y validada

## Resumen

Sistema de tracking GPS del repartidor desde la app móvil (APK Android) hacia el backend Railway, funcionando en **foreground** (app visible y pantalla encendida).

## Stack técnico

| Aspecto | Detalle |
|--------|---------|
| Frontend | React + Capacitor 8.x |
| Plugin | `@capacitor/geolocation@8.2.0` |
| Endpoint | `POST /api/v1/tracking/pedidos/:numeroDocumento/location` |
| Provider (payload) | `capacitor_geolocation` (nativo) o `browser_geolocation` (web) |
| Throttle | Mínimo **5 s** entre POSTs **o** **10 m** de desplazamiento |

## Flujo end-to-end

1. Repartidor inicia turno (`POST /api/v1/fleet/shifts/start`) con vehículo.
2. Repartidor toma pedido (**claim**) → backend fija `transport_started_at` y estado en proceso.
3. Frontend ejecuta `startDriverLocationTracking(numeroDocumento)`.
4. Plugin solicita permisos GPS (nativo) o `navigator.permissions` / watch (web).
5. `watchPosition` activo; en cada actualización el callback recibe la posición.
6. `handlePosition` aplica throttle (5 s o 10 m).
7. `postLocation` encadena el `POST` al backend (`apiFetch`).
8. Hasta **complete** del pedido: frontend ejecuta `stopDriverLocationTracking()`.
9. Se cierra el watch y se resetea la cadena de promesas (`postChain`).

## Validación realizada

### Setup

- APK debug compilado y probado en dispositivo (p. ej. TECNO KM4).
- Chrome Remote DevTools (`chrome://inspect`) conectado al WebView.
- Permisos GPS concedidos: ubicación precisa y/o aproximada (`location` + `coarseLocation` donde aplica).

### Logs verificados (Chrome Remote DevTools)

Ejemplos de prefijo `[driverTracking]`:

- `start() llamado con doc: …`
- `isNativePlatform: true`
- `checkPermissions` / `requestPermissions` con resultado concedido.
- `Iniciando Geolocation.watchPosition (nativo)…`
- `Position recibida (nativo): …`
- `POST → /api/v1/tracking/pedidos/…/location` + payload.
- `POST OK`

### BD (Railway / MySQL)

Tabla `tracking_order_locations` (o equivalente del modelo):

- `provider = 'capacitor_geolocation'`
- `latitude` / `longitude` coherentes con movimiento real.
- `accuracy_meters` en rango típico (p. ej. ~13–20 m según dispositivo).
- `speed_mps` alineado con desplazamiento cuando el SO lo expone.
- `recorded_at` con marcas de tiempo incrementales.

### Mapa admin

- `OrderLiveMapPage` / vista en vivo muestra la unidad en `/mapa` (o ruta equivalente).
- Marcador de unidad actualizado con nuevas ubicaciones.

## Archivos incluidos en el commit de FASE A

| Archivo | Cambio |
|---------|--------|
| `web/src/lib/driverLocationTracking.js` | **Nuevo** — módulo central (web + nativo, throttle, logs diagnóstico). |
| `web/src/pages/PedidosPage.jsx` | `start` tras claim, `stop` tras complete. |
| `web/src/pages/FleetPage.jsx` | Igual en panel de flota. |
| `web/src/context/DriverShiftContext.jsx` | `stop` al cerrar turno. |
| `web/src/App.jsx` | `stop` al logout. |
| `web/src/components/DriverShiftModal.jsx` | `stop` al volver al login desde el modal. |
| `web/package.json` / `web/package-lock.json` | Dependencia `@capacitor/geolocation@8.2.0`. |
| `web/android/` | Proyecto Android Capacitor + plugin (sync). |

**Fuera de alcance de este commit:** `docker-compose.yml`, cambios solo de mapa admin no ligados a tracking, etc.

## Limitaciones conocidas (esperadas en FASE A)

- **Solo foreground:** la app debe estar visible y la pantalla encendida para un reporting fiable. Al minimizar o bloquear, el tracking se **pausa** hasta volver al primer plano.
- **Sin foreground service:** Android puede limitar o suspender el WebView en segundo plano tras un tiempo.
- **Mapa admin:** posible confusión visual (p. ej. múltiples puntos azules) por superposición de “mi ubicación” del admin con origen/otros puntos del pedido en `OrderLiveMapPage` — **revisión pendiente** en otra iteración.
- **Provider `browser_geolocation`:** si un usuario usa la PWA/web sin APK, los POST pueden registrarse con ese `provider`; conviene auditar/analytics.

## Pendientes para FASE B (background tracking)

- Foreground Service en Android con notificación persistente.
- Permisos: `ACCESS_BACKGROUND_LOCATION`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION`, `POST_NOTIFICATIONS` (Android 13+).
- Evaluar `@capacitor-community/background-geolocation` o servicio nativo a medida.
- Política de batería: whitelisting / mitigación de Doze según fabricante.
- Rebuild APK y nueva ronda de smoke test tras FASE B.

## Decisiones técnicas

- **`@capacitor/geolocation` 8.2.0** (oficial, alineado con Capacitor 8) para FASE A en lugar de background-geolocation: menor complejidad para validar E2E primero.
- **Throttle 5 s / 10 m** como equilibrio entre frescura en mapa admin, red y batería (ajustable en `driverLocationTracking.js`).
- **Start tras claim** porque el backend fija `transport_started_at` en ese mismo flujo. **Stop** tras `complete`, `endShift` y logout.
- **Logs `[driverTracking]`** en consola para diagnóstico con Chrome Remote DevTools sin otra instrumentación.
- **Integración inline** en páginas/contexto (sin hook/componente dedicado) aceptada por simplicidad en FASE A.

## Próximos pasos sugeridos

1. **FASE B:** background + foreground service (estimación orientativa: varias horas de trabajo según alcance).
2. **Bug visual mapa admin:** puntos duplicados / leyenda en `OrderLiveMapPage`.
3. **Métricas:** consumo de batería con tracking activo 1–2 h.
4. **Afinado:** frecuencia / distancia según volumen real de viajes.
5. **Telemetría backend:** cobertura de ubicaciones por pedido completado.

## Riesgos identificados

- **Fabricantes agresivos** (Xiaomi, Huawei, etc.): aun con FGS, puede hacer falta whitelisting manual por el usuario.
- **Volumen de POSTs:** a ~5 s de intervalo teórico máximo, un trayecto largo genera muchas filas; valorar retención o downsampling histórico.
- **Carga en tiempo real:** cada `POST` puede disparar broadcast WebSocket; con muchos observadores del mismo pedido, vigilar carga en el hub bajo estrés real.
