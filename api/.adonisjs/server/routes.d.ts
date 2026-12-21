import '@adonisjs/core/types/http'

type ParamValue = string | number | bigint | boolean

export type ScannedRoutes = {
  ALL: {
    'auth.new_account.store': { paramsTuple?: []; params?: {} }
    'auth.access_token.store': { paramsTuple?: []; params?: {} }
    'auth.access_token.destroy': { paramsTuple?: []; params?: {} }
    'profile.profile.show': { paramsTuple?: []; params?: {} }
    'tracking.sa_dev.index': { paramsTuple?: []; params?: {} }
    'tracking.sa_dev.pedidos': { paramsTuple?: []; params?: {} }
    'tracking.tracking_orders.sync': { paramsTuple?: []; params?: {} }
    'tracking.tracking_orders.claim': { paramsTuple?: []; params?: {} }
    'tracking.tracking_orders.complete': { paramsTuple?: []; params?: {} }
    'tracking.tracking_orders.publish_location': { paramsTuple: [ParamValue]; params: {'numeroDocumento': ParamValue} }
    'tracking.tracking_orders.update_transport_reaction': { paramsTuple?: []; params?: {} }
    'tracking.tracking_orders.update_destination': { paramsTuple: [ParamValue]; params: {'numeroDocumento': ParamValue} }
    'tracking.tracking_orders.destroy_transport_observation': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'tracking.tracking_orders.list_transport_observations': { paramsTuple: [ParamValue]; params: {'numeroDocumento': ParamValue} }
    'tracking.tracking_orders.store_transport_observation': { paramsTuple: [ParamValue]; params: {'numeroDocumento': ParamValue} }
    'tracking.tracking_orders.index': { paramsTuple?: []; params?: {} }
    'tracking.tracking_orders.dashboard': { paramsTuple?: []; params?: {} }
    'tracking.tracking_orders.preview_destination': { paramsTuple: [ParamValue]; params: {'numeroDocumento': ParamValue} }
    'tracking.tracking_orders.live_location': { paramsTuple: [ParamValue]; params: {'numeroDocumento': ParamValue} }
    'tracking.public_tracking.timeline_by_document': { paramsTuple: [ParamValue]; params: {'numeroDocumento': ParamValue} }
    'tracking.public_tokens.store': { paramsTuple: [ParamValue]; params: {'numeroDocumento': ParamValue} }
    'tracking.public_tokens.show': { paramsTuple: [ParamValue]; params: {'numeroDocumento': ParamValue} }
    'tracking.public_tokens.destroy': { paramsTuple: [ParamValue]; params: {'numeroDocumento': ParamValue} }
    'admin.admin_users.index': { paramsTuple?: []; params?: {} }
    'admin.admin_users.store': { paramsTuple?: []; params?: {} }
    'admin.admin_users.approve': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.admin_users.reject': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.admin_stats.users': { paramsTuple?: []; params?: {} }
    'admin.admin_warehouses.index': { paramsTuple?: []; params?: {} }
    'admin.admin_warehouses.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.admin_warehouses.store': { paramsTuple?: []; params?: {} }
    'admin.admin_warehouses.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.admin_warehouses.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.public_tracking.metrics': { paramsTuple?: []; params?: {} }
    'fleet.fleet.stats': { paramsTuple?: []; params?: {} }
    'fleet.fleet.active_shifts': { paramsTuple?: []; params?: {} }
    'fleet.fleet.current_shift': { paramsTuple?: []; params?: {} }
    'fleet.fleet.start_shift': { paramsTuple?: []; params?: {} }
    'fleet.fleet.end_shift': { paramsTuple?: []; params?: {} }
    'fleet.fleet.vehicle_panel': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'fleet.fleet.update_vehicle_status': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'fleet.fleet.create_vehicle': { paramsTuple?: []; params?: {} }
    'fleet.fleet.create_expense': { paramsTuple?: []; params?: {} }
    'public.public_tracking.track': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'public.public_tracking.location': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'public.public_tracking.timeline': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'internal.internal_corporate_orders.from_corporate': { paramsTuple?: []; params?: {} }
  }
  GET: {
    'profile.profile.show': { paramsTuple?: []; params?: {} }
    'tracking.sa_dev.index': { paramsTuple?: []; params?: {} }
    'tracking.sa_dev.pedidos': { paramsTuple?: []; params?: {} }
    'tracking.tracking_orders.list_transport_observations': { paramsTuple: [ParamValue]; params: {'numeroDocumento': ParamValue} }
    'tracking.tracking_orders.index': { paramsTuple?: []; params?: {} }
    'tracking.tracking_orders.dashboard': { paramsTuple?: []; params?: {} }
    'tracking.tracking_orders.preview_destination': { paramsTuple: [ParamValue]; params: {'numeroDocumento': ParamValue} }
    'tracking.tracking_orders.live_location': { paramsTuple: [ParamValue]; params: {'numeroDocumento': ParamValue} }
    'tracking.public_tracking.timeline_by_document': { paramsTuple: [ParamValue]; params: {'numeroDocumento': ParamValue} }
    'tracking.public_tokens.show': { paramsTuple: [ParamValue]; params: {'numeroDocumento': ParamValue} }
    'admin.admin_users.index': { paramsTuple?: []; params?: {} }
    'admin.admin_stats.users': { paramsTuple?: []; params?: {} }
    'admin.admin_warehouses.index': { paramsTuple?: []; params?: {} }
    'admin.admin_warehouses.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.public_tracking.metrics': { paramsTuple?: []; params?: {} }
    'fleet.fleet.stats': { paramsTuple?: []; params?: {} }
    'fleet.fleet.active_shifts': { paramsTuple?: []; params?: {} }
    'fleet.fleet.current_shift': { paramsTuple?: []; params?: {} }
    'fleet.fleet.vehicle_panel': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'public.public_tracking.track': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'public.public_tracking.location': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'public.public_tracking.timeline': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
  }
  HEAD: {
    'profile.profile.show': { paramsTuple?: []; params?: {} }
    'tracking.sa_dev.index': { paramsTuple?: []; params?: {} }
    'tracking.sa_dev.pedidos': { paramsTuple?: []; params?: {} }
    'tracking.tracking_orders.list_transport_observations': { paramsTuple: [ParamValue]; params: {'numeroDocumento': ParamValue} }
    'tracking.tracking_orders.index': { paramsTuple?: []; params?: {} }
    'tracking.tracking_orders.dashboard': { paramsTuple?: []; params?: {} }
    'tracking.tracking_orders.preview_destination': { paramsTuple: [ParamValue]; params: {'numeroDocumento': ParamValue} }
    'tracking.tracking_orders.live_location': { paramsTuple: [ParamValue]; params: {'numeroDocumento': ParamValue} }
    'tracking.public_tracking.timeline_by_document': { paramsTuple: [ParamValue]; params: {'numeroDocumento': ParamValue} }
    'tracking.public_tokens.show': { paramsTuple: [ParamValue]; params: {'numeroDocumento': ParamValue} }
    'admin.admin_users.index': { paramsTuple?: []; params?: {} }
    'admin.admin_stats.users': { paramsTuple?: []; params?: {} }
    'admin.admin_warehouses.index': { paramsTuple?: []; params?: {} }
    'admin.admin_warehouses.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.public_tracking.metrics': { paramsTuple?: []; params?: {} }
    'fleet.fleet.stats': { paramsTuple?: []; params?: {} }
    'fleet.fleet.active_shifts': { paramsTuple?: []; params?: {} }
    'fleet.fleet.current_shift': { paramsTuple?: []; params?: {} }
    'fleet.fleet.vehicle_panel': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'public.public_tracking.track': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'public.public_tracking.location': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'public.public_tracking.timeline': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
  }
  POST: {
    'auth.new_account.store': { paramsTuple?: []; params?: {} }
    'auth.access_token.store': { paramsTuple?: []; params?: {} }
    'auth.access_token.destroy': { paramsTuple?: []; params?: {} }
    'tracking.tracking_orders.sync': { paramsTuple?: []; params?: {} }
    'tracking.tracking_orders.claim': { paramsTuple?: []; params?: {} }
    'tracking.tracking_orders.complete': { paramsTuple?: []; params?: {} }
    'tracking.tracking_orders.publish_location': { paramsTuple: [ParamValue]; params: {'numeroDocumento': ParamValue} }
    'tracking.tracking_orders.store_transport_observation': { paramsTuple: [ParamValue]; params: {'numeroDocumento': ParamValue} }
    'tracking.public_tokens.store': { paramsTuple: [ParamValue]; params: {'numeroDocumento': ParamValue} }
    'admin.admin_users.store': { paramsTuple?: []; params?: {} }
    'admin.admin_users.approve': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.admin_users.reject': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.admin_warehouses.store': { paramsTuple?: []; params?: {} }
    'fleet.fleet.start_shift': { paramsTuple?: []; params?: {} }
    'fleet.fleet.end_shift': { paramsTuple?: []; params?: {} }
    'fleet.fleet.create_vehicle': { paramsTuple?: []; params?: {} }
    'fleet.fleet.create_expense': { paramsTuple?: []; params?: {} }
    'internal.internal_corporate_orders.from_corporate': { paramsTuple?: []; params?: {} }
  }
  PATCH: {
    'tracking.tracking_orders.update_transport_reaction': { paramsTuple?: []; params?: {} }
    'tracking.tracking_orders.update_destination': { paramsTuple: [ParamValue]; params: {'numeroDocumento': ParamValue} }
    'fleet.fleet.update_vehicle_status': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
  }
  DELETE: {
    'tracking.tracking_orders.destroy_transport_observation': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'tracking.public_tokens.destroy': { paramsTuple: [ParamValue]; params: {'numeroDocumento': ParamValue} }
    'admin.admin_warehouses.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
  }
  PUT: {
    'admin.admin_warehouses.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
  }
}
declare module '@adonisjs/core/types/http' {
  export interface RoutesList extends ScannedRoutes {}
}