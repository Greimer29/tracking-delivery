/* eslint-disable prettier/prettier */
import type { AdonisEndpoint } from '@tuyau/core/types'
import type { Registry } from './schema.d.ts'
import type { ApiDefinition } from './tree.d.ts'

export type { Route, Path } from './schema.d.ts'

const placeholder: any = {}

const routes = {
  'auth.new_account.store': {
    methods: ["POST"],
    pattern: '/api/v1/auth/signup',
    tokens: [[0,"api"],[0,"v1"],[0,"auth"],[0,"signup"]],
    types: placeholder as Registry['auth.new_account.store']['types'],
  },
  'auth.access_token.store': {
    methods: ["POST"],
    pattern: '/api/v1/auth/login',
    tokens: [[0,"api"],[0,"v1"],[0,"auth"],[0,"login"]],
    types: placeholder as Registry['auth.access_token.store']['types'],
  },
  'auth.access_token.destroy': {
    methods: ["POST"],
    pattern: '/api/v1/auth/logout',
    tokens: [[0,"api"],[0,"v1"],[0,"auth"],[0,"logout"]],
    types: placeholder as Registry['auth.access_token.destroy']['types'],
  },
  'profile.profile.show': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/account/profile',
    tokens: [[0,"api"],[0,"v1"],[0,"account"],[0,"profile"]],
    types: placeholder as Registry['profile.profile.show']['types'],
  },
  'tracking.sa_dev.index': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/tracking/sadev',
    tokens: [[0,"api"],[0,"v1"],[0,"tracking"],[0,"sadev"]],
    types: placeholder as Registry['tracking.sa_dev.index']['types'],
  },
  'tracking.sa_dev.pedidos': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/tracking/sadev/pedidos',
    tokens: [[0,"api"],[0,"v1"],[0,"tracking"],[0,"sadev"],[0,"pedidos"]],
    types: placeholder as Registry['tracking.sa_dev.pedidos']['types'],
  },
  'tracking.tracking_orders.store': {
    methods: ["POST"],
    pattern: '/api/v1/tracking/pedidos',
    tokens: [[0,"api"],[0,"v1"],[0,"tracking"],[0,"pedidos"]],
    types: placeholder as Registry['tracking.tracking_orders.store']['types'],
  },
  'tracking.tracking_order_erp.sync': {
    methods: ["POST"],
    pattern: '/api/v1/tracking/pedidos/sync',
    tokens: [[0,"api"],[0,"v1"],[0,"tracking"],[0,"pedidos"],[0,"sync"]],
    types: placeholder as Registry['tracking.tracking_order_erp.sync']['types'],
  },
  'tracking.tracking_order_lifecycle.claim': {
    methods: ["POST"],
    pattern: '/api/v1/tracking/pedidos/claim',
    tokens: [[0,"api"],[0,"v1"],[0,"tracking"],[0,"pedidos"],[0,"claim"]],
    types: placeholder as Registry['tracking.tracking_order_lifecycle.claim']['types'],
  },
  'tracking.tracking_order_lifecycle.complete': {
    methods: ["POST"],
    pattern: '/api/v1/tracking/pedidos/complete',
    tokens: [[0,"api"],[0,"v1"],[0,"tracking"],[0,"pedidos"],[0,"complete"]],
    types: placeholder as Registry['tracking.tracking_order_lifecycle.complete']['types'],
  },
  'tracking.tracking_order_location.publish_location': {
    methods: ["POST"],
    pattern: '/api/v1/tracking/pedidos/:numeroDocumento/location',
    tokens: [[0,"api"],[0,"v1"],[0,"tracking"],[0,"pedidos"],[1,"numeroDocumento"],[0,"location"]],
    types: placeholder as Registry['tracking.tracking_order_location.publish_location']['types'],
  },
  'tracking.tracking_order_lifecycle.update_transport_reaction': {
    methods: ["PATCH"],
    pattern: '/api/v1/tracking/pedidos/transport-reaction',
    tokens: [[0,"api"],[0,"v1"],[0,"tracking"],[0,"pedidos"],[0,"transport-reaction"]],
    types: placeholder as Registry['tracking.tracking_order_lifecycle.update_transport_reaction']['types'],
  },
  'tracking.tracking_order_location.update_destination': {
    methods: ["PATCH"],
    pattern: '/api/v1/tracking/pedidos/:numeroDocumento/destination',
    tokens: [[0,"api"],[0,"v1"],[0,"tracking"],[0,"pedidos"],[1,"numeroDocumento"],[0,"destination"]],
    types: placeholder as Registry['tracking.tracking_order_location.update_destination']['types'],
  },
  'tracking.tracking_order_lifecycle.destroy_transport_observation': {
    methods: ["DELETE"],
    pattern: '/api/v1/tracking/pedidos/transport-observations/:id',
    tokens: [[0,"api"],[0,"v1"],[0,"tracking"],[0,"pedidos"],[0,"transport-observations"],[1,"id"]],
    types: placeholder as Registry['tracking.tracking_order_lifecycle.destroy_transport_observation']['types'],
  },
  'tracking.tracking_order_lifecycle.list_transport_observations': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/tracking/pedidos/:numeroDocumento/transport-observations',
    tokens: [[0,"api"],[0,"v1"],[0,"tracking"],[0,"pedidos"],[1,"numeroDocumento"],[0,"transport-observations"]],
    types: placeholder as Registry['tracking.tracking_order_lifecycle.list_transport_observations']['types'],
  },
  'tracking.tracking_order_lifecycle.store_transport_observation': {
    methods: ["POST"],
    pattern: '/api/v1/tracking/pedidos/:numeroDocumento/transport-observations',
    tokens: [[0,"api"],[0,"v1"],[0,"tracking"],[0,"pedidos"],[1,"numeroDocumento"],[0,"transport-observations"]],
    types: placeholder as Registry['tracking.tracking_order_lifecycle.store_transport_observation']['types'],
  },
  'tracking.tracking_orders.index': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/tracking/pedidos/stored',
    tokens: [[0,"api"],[0,"v1"],[0,"tracking"],[0,"pedidos"],[0,"stored"]],
    types: placeholder as Registry['tracking.tracking_orders.index']['types'],
  },
  'tracking.tracking_orders.dashboard': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/tracking/pedidos/dashboard',
    tokens: [[0,"api"],[0,"v1"],[0,"tracking"],[0,"pedidos"],[0,"dashboard"]],
    types: placeholder as Registry['tracking.tracking_orders.dashboard']['types'],
  },
  'tracking.tracking_order_location.preview_destination': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/tracking/pedidos/:numeroDocumento/destination-preview',
    tokens: [[0,"api"],[0,"v1"],[0,"tracking"],[0,"pedidos"],[1,"numeroDocumento"],[0,"destination-preview"]],
    types: placeholder as Registry['tracking.tracking_order_location.preview_destination']['types'],
  },
  'tracking.tracking_order_location.live_location': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/tracking/pedidos/:numeroDocumento/live-location',
    tokens: [[0,"api"],[0,"v1"],[0,"tracking"],[0,"pedidos"],[1,"numeroDocumento"],[0,"live-location"]],
    types: placeholder as Registry['tracking.tracking_order_location.live_location']['types'],
  },
  'tracking.public_tracking.timeline_by_document': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/tracking/pedidos/:numeroDocumento/timeline',
    tokens: [[0,"api"],[0,"v1"],[0,"tracking"],[0,"pedidos"],[1,"numeroDocumento"],[0,"timeline"]],
    types: placeholder as Registry['tracking.public_tracking.timeline_by_document']['types'],
  },
  'tracking.public_tokens.store': {
    methods: ["POST"],
    pattern: '/api/v1/tracking/pedidos/:numeroDocumento/public-token',
    tokens: [[0,"api"],[0,"v1"],[0,"tracking"],[0,"pedidos"],[1,"numeroDocumento"],[0,"public-token"]],
    types: placeholder as Registry['tracking.public_tokens.store']['types'],
  },
  'tracking.public_tokens.show': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/tracking/pedidos/:numeroDocumento/public-token',
    tokens: [[0,"api"],[0,"v1"],[0,"tracking"],[0,"pedidos"],[1,"numeroDocumento"],[0,"public-token"]],
    types: placeholder as Registry['tracking.public_tokens.show']['types'],
  },
  'tracking.public_tokens.destroy': {
    methods: ["DELETE"],
    pattern: '/api/v1/tracking/pedidos/:numeroDocumento/public-token',
    tokens: [[0,"api"],[0,"v1"],[0,"tracking"],[0,"pedidos"],[1,"numeroDocumento"],[0,"public-token"]],
    types: placeholder as Registry['tracking.public_tokens.destroy']['types'],
  },
  'admin.admin_users.index': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/admin/users',
    tokens: [[0,"api"],[0,"v1"],[0,"admin"],[0,"users"]],
    types: placeholder as Registry['admin.admin_users.index']['types'],
  },
  'admin.admin_users.store': {
    methods: ["POST"],
    pattern: '/api/v1/admin/users',
    tokens: [[0,"api"],[0,"v1"],[0,"admin"],[0,"users"]],
    types: placeholder as Registry['admin.admin_users.store']['types'],
  },
  'admin.admin_users.approve': {
    methods: ["POST"],
    pattern: '/api/v1/admin/users/:id/approve',
    tokens: [[0,"api"],[0,"v1"],[0,"admin"],[0,"users"],[1,"id"],[0,"approve"]],
    types: placeholder as Registry['admin.admin_users.approve']['types'],
  },
  'admin.admin_users.reject': {
    methods: ["POST"],
    pattern: '/api/v1/admin/users/:id/reject',
    tokens: [[0,"api"],[0,"v1"],[0,"admin"],[0,"users"],[1,"id"],[0,"reject"]],
    types: placeholder as Registry['admin.admin_users.reject']['types'],
  },
  'admin.admin_stats.users': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/admin/stats/users',
    tokens: [[0,"api"],[0,"v1"],[0,"admin"],[0,"stats"],[0,"users"]],
    types: placeholder as Registry['admin.admin_stats.users']['types'],
  },
  'admin.admin_warehouses.index': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/admin/warehouses',
    tokens: [[0,"api"],[0,"v1"],[0,"admin"],[0,"warehouses"]],
    types: placeholder as Registry['admin.admin_warehouses.index']['types'],
  },
  'admin.admin_warehouses.show': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/admin/warehouses/:id',
    tokens: [[0,"api"],[0,"v1"],[0,"admin"],[0,"warehouses"],[1,"id"]],
    types: placeholder as Registry['admin.admin_warehouses.show']['types'],
  },
  'admin.admin_warehouses.store': {
    methods: ["POST"],
    pattern: '/api/v1/admin/warehouses',
    tokens: [[0,"api"],[0,"v1"],[0,"admin"],[0,"warehouses"]],
    types: placeholder as Registry['admin.admin_warehouses.store']['types'],
  },
  'admin.admin_warehouses.update': {
    methods: ["PUT"],
    pattern: '/api/v1/admin/warehouses/:id',
    tokens: [[0,"api"],[0,"v1"],[0,"admin"],[0,"warehouses"],[1,"id"]],
    types: placeholder as Registry['admin.admin_warehouses.update']['types'],
  },
  'admin.admin_warehouses.destroy': {
    methods: ["DELETE"],
    pattern: '/api/v1/admin/warehouses/:id',
    tokens: [[0,"api"],[0,"v1"],[0,"admin"],[0,"warehouses"],[1,"id"]],
    types: placeholder as Registry['admin.admin_warehouses.destroy']['types'],
  },
  'admin.public_tracking.metrics': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/admin/public-metrics',
    tokens: [[0,"api"],[0,"v1"],[0,"admin"],[0,"public-metrics"]],
    types: placeholder as Registry['admin.public_tracking.metrics']['types'],
  },
  'admin.admin_erp_config.show': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/admin/erp-config',
    tokens: [[0,"api"],[0,"v1"],[0,"admin"],[0,"erp-config"]],
    types: placeholder as Registry['admin.admin_erp_config.show']['types'],
  },
  'admin.admin_erp_config.update': {
    methods: ["PUT"],
    pattern: '/api/v1/admin/erp-config',
    tokens: [[0,"api"],[0,"v1"],[0,"admin"],[0,"erp-config"]],
    types: placeholder as Registry['admin.admin_erp_config.update']['types'],
  },
  'admin.admin_erp_config.rotate_bridge_key': {
    methods: ["POST"],
    pattern: '/api/v1/admin/erp-config/rotate-bridge-key',
    tokens: [[0,"api"],[0,"v1"],[0,"admin"],[0,"erp-config"],[0,"rotate-bridge-key"]],
    types: placeholder as Registry['admin.admin_erp_config.rotate_bridge_key']['types'],
  },
  'admin.admin_erp_config.test_connection': {
    methods: ["POST"],
    pattern: '/api/v1/admin/erp-config/test-connection',
    tokens: [[0,"api"],[0,"v1"],[0,"admin"],[0,"erp-config"],[0,"test-connection"]],
    types: placeholder as Registry['admin.admin_erp_config.test_connection']['types'],
  },
  'fleet.fleet.stats': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/fleet/stats',
    tokens: [[0,"api"],[0,"v1"],[0,"fleet"],[0,"stats"]],
    types: placeholder as Registry['fleet.fleet.stats']['types'],
  },
  'fleet.fleet.active_shifts': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/fleet/shifts/active',
    tokens: [[0,"api"],[0,"v1"],[0,"fleet"],[0,"shifts"],[0,"active"]],
    types: placeholder as Registry['fleet.fleet.active_shifts']['types'],
  },
  'fleet.fleet.current_shift': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/fleet/shifts/current',
    tokens: [[0,"api"],[0,"v1"],[0,"fleet"],[0,"shifts"],[0,"current"]],
    types: placeholder as Registry['fleet.fleet.current_shift']['types'],
  },
  'fleet.fleet.start_shift': {
    methods: ["POST"],
    pattern: '/api/v1/fleet/shifts/start',
    tokens: [[0,"api"],[0,"v1"],[0,"fleet"],[0,"shifts"],[0,"start"]],
    types: placeholder as Registry['fleet.fleet.start_shift']['types'],
  },
  'fleet.fleet.end_shift': {
    methods: ["POST"],
    pattern: '/api/v1/fleet/shifts/end',
    tokens: [[0,"api"],[0,"v1"],[0,"fleet"],[0,"shifts"],[0,"end"]],
    types: placeholder as Registry['fleet.fleet.end_shift']['types'],
  },
  'fleet.fleet.vehicle_panel': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/fleet/vehicles/:id/panel',
    tokens: [[0,"api"],[0,"v1"],[0,"fleet"],[0,"vehicles"],[1,"id"],[0,"panel"]],
    types: placeholder as Registry['fleet.fleet.vehicle_panel']['types'],
  },
  'fleet.fleet.update_vehicle_status': {
    methods: ["PATCH"],
    pattern: '/api/v1/fleet/vehicles/:id/status',
    tokens: [[0,"api"],[0,"v1"],[0,"fleet"],[0,"vehicles"],[1,"id"],[0,"status"]],
    types: placeholder as Registry['fleet.fleet.update_vehicle_status']['types'],
  },
  'fleet.fleet.create_vehicle': {
    methods: ["POST"],
    pattern: '/api/v1/fleet/vehicles',
    tokens: [[0,"api"],[0,"v1"],[0,"fleet"],[0,"vehicles"]],
    types: placeholder as Registry['fleet.fleet.create_vehicle']['types'],
  },
  'fleet.fleet.create_expense': {
    methods: ["POST"],
    pattern: '/api/v1/fleet/expenses',
    tokens: [[0,"api"],[0,"v1"],[0,"fleet"],[0,"expenses"]],
    types: placeholder as Registry['fleet.fleet.create_expense']['types'],
  },
  'public.public_tracking.track': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/public/track/:token',
    tokens: [[0,"api"],[0,"v1"],[0,"public"],[0,"track"],[1,"token"]],
    types: placeholder as Registry['public.public_tracking.track']['types'],
  },
  'public.public_tracking.location': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/public/track/:token/location',
    tokens: [[0,"api"],[0,"v1"],[0,"public"],[0,"track"],[1,"token"],[0,"location"]],
    types: placeholder as Registry['public.public_tracking.location']['types'],
  },
  'public.public_tracking.timeline': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/public/track/:token/timeline',
    tokens: [[0,"api"],[0,"v1"],[0,"public"],[0,"track"],[1,"token"],[0,"timeline"]],
    types: placeholder as Registry['public.public_tracking.timeline']['types'],
  },
  'internal.internal_corporate_orders.from_corporate': {
    methods: ["POST"],
    pattern: '/api/v1/internal/orders/from-corporate',
    tokens: [[0,"api"],[0,"v1"],[0,"internal"],[0,"orders"],[0,"from-corporate"]],
    types: placeholder as Registry['internal.internal_corporate_orders.from_corporate']['types'],
  },
} as const satisfies Record<string, AdonisEndpoint>

export { routes }

export const registry = {
  routes,
  $tree: {} as ApiDefinition,
}

declare module '@tuyau/core/types' {
  export interface UserRegistry {
    routes: typeof routes
    $tree: ApiDefinition
  }
}
