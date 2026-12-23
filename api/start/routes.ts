/*
|--------------------------------------------------------------------------
| Routes file
|--------------------------------------------------------------------------
|
| The routes file is used for defining the HTTP routes.
|
*/

import { middleware } from '#start/kernel'
import router from '@adonisjs/core/services/router'
import { controllers } from '#generated/controllers'
const SaDevController = () => import('#controllers/sadev_controller')
const TrackingOrdersController = () => import('#controllers/tracking_orders_controller')
const TrackingOrderLifecycleController = () =>
  import('#controllers/tracking_order_lifecycle_controller')
const TrackingOrderLocationController = () =>
  import('#controllers/tracking_order_location_controller')
const TrackingOrderErpController = () => import('#controllers/tracking_order_erp_controller')
const AdminUsersController = () => import('#controllers/admin_users_controller')
const AdminStatsController = () => import('#controllers/admin_stats_controller')
const AdminWarehousesController = () => import('#controllers/admin_warehouses_controller')
const FleetController = () => import('#controllers/fleet_controller')
const PublicTrackingController = () => import('#controllers/public_tracking_controller')
const InternalCorporateOrdersController = () =>
  import('#controllers/internal_corporate_orders_controller')
const PublicTokensController = () => import('#controllers/public_tokens_controller')
const AdminErpConfigController = () => import('#controllers/admin_erp_config_controller')
const AdminReportsController = () => import('#controllers/admin_reports_controller')
const AdminDashboardController = () => import('#controllers/admin_dashboard_controller')
const TrackingRouteController = () => import('#controllers/tracking_route_controller')

router.get('/', () => {
  return { hello: 'world' }
})

router
  .group(() => {
    router
      .group(() => {
        router.post('signup', [controllers.NewAccount, 'store'])
        router.post('login', [controllers.AccessToken, 'store'])
        router.post('logout', [controllers.AccessToken, 'destroy']).use(middleware.auth())
        router.patch('password', [controllers.Profile, 'updatePassword']).use(middleware.auth())
      })
      .prefix('auth')
      .as('auth')

    router
      .group(() => {
        router.get('/profile', [controllers.Profile, 'show'])
        router.patch('/profile', [controllers.Profile, 'update'])
        router.patch('/password', [controllers.Profile, 'updatePassword'])
        router.delete('/', [controllers.Profile, 'destroy'])
      })
      .prefix('account')
      .as('profile')
      .use(middleware.auth())

    router
      .group(() => {
        // Datos corporativos crudos: solo admin/supervisor.
        router
          .group(() => {
            router.get('sadev', [SaDevController, 'index'])
            router.get('sadev/pedidos', [SaDevController, 'pedidos'])
          })
          .use(middleware.role(['admin', 'supervisor']))
        // Creación manual standalone: admin/supervisor, sin ERP.
        router
          .post('pedidos', [TrackingOrdersController, 'store'])
          .use(middleware.role(['admin', 'supervisor']))
        router.post('pedidos/sync', [TrackingOrderErpController, 'sync'])
        router.post('pedidos/claim', [TrackingOrderLifecycleController, 'claim'])
        router.post('pedidos/complete', [TrackingOrderLifecycleController, 'complete'])
        router.post('pedidos/:numeroDocumento/location', [
          TrackingOrderLocationController,
          'publishLocation',
        ])
        router.patch('pedidos/transport-reaction', [
          TrackingOrderLifecycleController,
          'updateTransportReaction',
        ])
        router.patch('pedidos/:numeroDocumento/destination', [
          TrackingOrderLocationController,
          'updateDestination',
        ])
        router.delete('pedidos/transport-observations/:id', [
          TrackingOrderLifecycleController,
          'destroyTransportObservation',
        ])
        router.get('pedidos/:numeroDocumento/transport-observations', [
          TrackingOrderLifecycleController,
          'listTransportObservations',
        ])
        router.post('pedidos/:numeroDocumento/transport-observations', [
          TrackingOrderLifecycleController,
          'storeTransportObservation',
        ])
        router.get('pedidos/stored', [TrackingOrdersController, 'index'])
        router.get('pedidos/lookup', [TrackingOrdersController, 'lookup'])
        router.get('pedidos/dashboard', [TrackingOrdersController, 'dashboard'])
        router.get('pedidos/:numeroDocumento/destination-preview', [
          TrackingOrderLocationController,
          'previewDestination',
        ])
        router.get('pedidos/:numeroDocumento/live-location', [
          TrackingOrderLocationController,
          'liveLocation',
        ])
        router.get('pedidos/:id/route', [TrackingRouteController, 'show'])
        router.get('pedidos/:numeroDocumento/timeline', [
          PublicTrackingController,
          'timelineByDocument',
        ])
        // Enlace público cifrado del pedido: solo admin/supervisor.
        router
          .group(() => {
            router.post('pedidos/:numeroDocumento/public-token', [
              PublicTokensController,
              'store',
            ])
            router.get('pedidos/:numeroDocumento/public-token', [PublicTokensController, 'show'])
            router.delete('pedidos/:numeroDocumento/public-token', [
              PublicTokensController,
              'destroy',
            ])
          })
          .use(middleware.role(['admin', 'supervisor']))
      })
      .prefix('tracking')
      .as('tracking')
      .use(middleware.auth())

    router
      .group(() => {
        router.get('users', [AdminUsersController, 'index'])
        router.post('users', [AdminUsersController, 'store'])
        router.patch('users/:id', [AdminUsersController, 'update'])
        router.delete('users/:id', [AdminUsersController, 'destroy'])
        router.post('users/:id/approve', [AdminUsersController, 'approve'])
        router.post('users/:id/reject', [AdminUsersController, 'reject'])
        router.get('stats/users', [AdminStatsController, 'users'])
        router.get('warehouses', [AdminWarehousesController, 'index'])
        router.get('warehouses/:id', [AdminWarehousesController, 'show'])
        router.post('warehouses', [AdminWarehousesController, 'store'])
        router.put('warehouses/:id', [AdminWarehousesController, 'update'])
        router.delete('warehouses/:id', [AdminWarehousesController, 'destroy'])
        router.get('public-metrics', [PublicTrackingController, 'metrics'])
        // Configurar ERP (Fase 2): solo admin por el grupo.
        router.get('erp-config', [AdminErpConfigController, 'show'])
        router.put('erp-config', [AdminErpConfigController, 'update'])
        router.post('erp-config/rotate-bridge-key', [
          AdminErpConfigController,
          'rotateBridgeKey',
        ])
        router.post('erp-config/test-connection', [
          AdminErpConfigController,
          'testConnection',
        ])
      })
      .prefix('admin')
      .as('admin')
      .use([middleware.auth(), middleware.role(['admin'])])

    // Búsqueda global de pedidos (código, factura, cliente, token/hash o enlace /track/...).
    // Autenticado: admin, supervisor y repartidor (cuentas aprobadas).
    router
      .group(() => {
        router.get('lookup', [TrackingOrdersController, 'lookup'])
        router.get('/', [TrackingOrdersController, 'index'])
      })
      .prefix('tracking-orders')
      .as('tracking-orders')
      .use(middleware.auth())

    // Centro de Control y Monitor Admin: admin/supervisor.
    router
      .group(() => {
        router.get('dashboard', [AdminDashboardController, 'index'])
        router.get('orders/assign-options', [TrackingOrdersController, 'assignOptions'])
        router.patch('orders/:id/assign', [TrackingOrdersController, 'assign'])
      })
      .prefix('admin')
      .as('admin.ops')
      .use([middleware.auth(), middleware.role(['admin', 'supervisor'])])

    // Reportes Fase 3: admin/supervisor.
    router
      .group(() => {
        router.get('summary', [AdminReportsController, 'summary'])
        router.get('employees', [AdminReportsController, 'employees'])
        router.get('vehicles', [AdminReportsController, 'vehicles'])
        router.get('shifts', [AdminReportsController, 'shifts'])
      })
      .prefix('admin/reports')
      .as('admin.reports')
      .use([middleware.auth(), middleware.role(['admin', 'supervisor'])])

    router
      .group(() => {
        router.get('stats', [FleetController, 'stats'])
        router.get('shifts/active', [FleetController, 'activeShifts'])
        router.get('shifts/current', [FleetController, 'currentShift'])
        router.post('shifts/start', [FleetController, 'startShift'])
        router.post('shifts/end', [FleetController, 'endShift'])
        router.get('vehicles/:id/panel', [FleetController, 'vehiclePanel'])
        router.patch('vehicles/:id/status', [FleetController, 'updateVehicleStatus'])
        router.patch('vehicles/:id', [FleetController, 'updateVehicle'])
        router.post('vehicles/:id/fuel-calibration', [FleetController, 'fuelCalibration'])
        router.get('vehicles/:id/fuel-logs', [FleetController, 'fuelLogs'])
        router.post('vehicles', [FleetController, 'createVehicle'])
        router.post('expenses', [FleetController, 'createExpense'])
      })
      .prefix('fleet')
      .as('fleet')
      .use(middleware.auth())

    // Tracking público SOLO por token cifrado revocable (Fase 1).
    // El acceso por numeroDocumento y las métricas públicas se cerraron:
    // permitían enumerar pedidos y filtrar datos internos.
    router
      .group(() => {
        router.get('track/:token', [PublicTrackingController, 'track'])
        router.get('track/:token/location', [PublicTrackingController, 'location'])
        router.get('track/:token/timeline', [PublicTrackingController, 'timeline'])
        router.get('track/:token/route', [PublicTrackingController, 'route'])
      })
      .prefix('public')
      .as('public')
      .use(middleware.rateLimit())

    router
      .group(() => {
        router.post('orders/from-corporate', [InternalCorporateOrdersController, 'fromCorporate'])
      })
      .prefix('internal')
      .as('internal')
  })
  .prefix('/api/v1')

