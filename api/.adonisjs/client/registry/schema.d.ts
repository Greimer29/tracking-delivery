/* eslint-disable prettier/prettier */
/// <reference path="../manifest.d.ts" />

import type { ExtractBody, ExtractErrorResponse, ExtractQuery, ExtractQueryForGet, ExtractRawResponse, ExtractResponse, Method, PathWithRegistry, PatternsByMethod, RouteWithRegistry } from '@tuyau/core/types'
import type { InferInput, SimpleError } from '@vinejs/vine/types'
import type { routes } from './index.ts'

export type ParamValue = string | number | bigint | boolean

export interface Registry {
  'auth.new_account.store': {
    methods: ["POST"]
    pattern: '/api/v1/auth/signup'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/user').signupValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/user').signupValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/new_account_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/new_account_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/new_account_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'auth.access_token.store': {
    methods: ["POST"]
    pattern: '/api/v1/auth/login'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/user').loginValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/user').loginValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/access_token_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/access_token_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/access_token_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'auth.access_token.destroy': {
    methods: ["POST"]
    pattern: '/api/v1/auth/logout'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/access_token_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/access_token_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/access_token_controller').default['destroy']>>>
    }
  }
  'profile.profile.show': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/account/profile'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/profile_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/profile_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/profile_controller').default['show']>>>
    }
  }
  'tracking.sa_dev.index': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/tracking/sadev'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/sadev_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/sadev_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/sadev_controller').default['index']>>>
    }
  }
  'tracking.sa_dev.pedidos': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/tracking/sadev/pedidos'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/sadev_controller').default['pedidos']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/sadev_controller').default['pedidos']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/sadev_controller').default['pedidos']>>>
    }
  }
  'tracking.tracking_orders.store': {
    methods: ["POST"]
    pattern: '/api/v1/tracking/pedidos'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/tracking_orders').createManualTrackingOrderValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/tracking_orders').createManualTrackingOrderValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/tracking_orders_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/tracking_orders_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/tracking_orders_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'tracking.tracking_order_erp.sync': {
    methods: ["POST"]
    pattern: '/api/v1/tracking/pedidos/sync'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/tracking_order_erp_controller').default['sync']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/tracking_order_erp_controller').default['sync']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/tracking_order_erp_controller').default['sync']>>>
    }
  }
  'tracking.tracking_order_lifecycle.claim': {
    methods: ["POST"]
    pattern: '/api/v1/tracking/pedidos/claim'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/tracking_order_lifecycle_controller').default['claim']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/tracking_order_lifecycle_controller').default['claim']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/tracking_order_lifecycle_controller').default['claim']>>>
    }
  }
  'tracking.tracking_order_lifecycle.complete': {
    methods: ["POST"]
    pattern: '/api/v1/tracking/pedidos/complete'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/tracking_order_lifecycle_controller').default['complete']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/tracking_order_lifecycle_controller').default['complete']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/tracking_order_lifecycle_controller').default['complete']>>>
    }
  }
  'tracking.tracking_order_location.publish_location': {
    methods: ["POST"]
    pattern: '/api/v1/tracking/pedidos/:numeroDocumento/location'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { numeroDocumento: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/tracking_order_location_controller').default['publishLocation']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/tracking_order_location_controller').default['publishLocation']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/tracking_order_location_controller').default['publishLocation']>>>
    }
  }
  'tracking.tracking_order_lifecycle.update_transport_reaction': {
    methods: ["PATCH"]
    pattern: '/api/v1/tracking/pedidos/transport-reaction'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/tracking_order_lifecycle_controller').default['updateTransportReaction']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/tracking_order_lifecycle_controller').default['updateTransportReaction']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/tracking_order_lifecycle_controller').default['updateTransportReaction']>>>
    }
  }
  'tracking.tracking_order_location.update_destination': {
    methods: ["PATCH"]
    pattern: '/api/v1/tracking/pedidos/:numeroDocumento/destination'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { numeroDocumento: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/tracking_order_location_controller').default['updateDestination']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/tracking_order_location_controller').default['updateDestination']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/tracking_order_location_controller').default['updateDestination']>>>
    }
  }
  'tracking.tracking_order_lifecycle.destroy_transport_observation': {
    methods: ["DELETE"]
    pattern: '/api/v1/tracking/pedidos/transport-observations/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/tracking_order_lifecycle_controller').default['destroyTransportObservation']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/tracking_order_lifecycle_controller').default['destroyTransportObservation']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/tracking_order_lifecycle_controller').default['destroyTransportObservation']>>>
    }
  }
  'tracking.tracking_order_lifecycle.list_transport_observations': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/tracking/pedidos/:numeroDocumento/transport-observations'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { numeroDocumento: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/tracking_order_lifecycle_controller').default['listTransportObservations']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/tracking_order_lifecycle_controller').default['listTransportObservations']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/tracking_order_lifecycle_controller').default['listTransportObservations']>>>
    }
  }
  'tracking.tracking_order_lifecycle.store_transport_observation': {
    methods: ["POST"]
    pattern: '/api/v1/tracking/pedidos/:numeroDocumento/transport-observations'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { numeroDocumento: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/tracking_order_lifecycle_controller').default['storeTransportObservation']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/tracking_order_lifecycle_controller').default['storeTransportObservation']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/tracking_order_lifecycle_controller').default['storeTransportObservation']>>>
    }
  }
  'tracking.tracking_orders.index': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/tracking/pedidos/stored'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/tracking_orders_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/tracking_orders_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/tracking_orders_controller').default['index']>>>
    }
  }
  'tracking.tracking_orders.dashboard': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/tracking/pedidos/dashboard'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/tracking_orders_controller').default['dashboard']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/tracking_orders_controller').default['dashboard']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/tracking_orders_controller').default['dashboard']>>>
    }
  }
  'tracking.tracking_order_location.preview_destination': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/tracking/pedidos/:numeroDocumento/destination-preview'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { numeroDocumento: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/tracking_order_location_controller').default['previewDestination']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/tracking_order_location_controller').default['previewDestination']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/tracking_order_location_controller').default['previewDestination']>>>
    }
  }
  'tracking.tracking_order_location.live_location': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/tracking/pedidos/:numeroDocumento/live-location'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { numeroDocumento: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/tracking_order_location_controller').default['liveLocation']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/tracking_order_location_controller').default['liveLocation']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/tracking_order_location_controller').default['liveLocation']>>>
    }
  }
  'tracking.public_tracking.timeline_by_document': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/tracking/pedidos/:numeroDocumento/timeline'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { numeroDocumento: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/public_tracking_controller').default['timelineByDocument']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/public_tracking_controller').default['timelineByDocument']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/public_tracking_controller').default['timelineByDocument']>>>
    }
  }
  'tracking.public_tokens.store': {
    methods: ["POST"]
    pattern: '/api/v1/tracking/pedidos/:numeroDocumento/public-token'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { numeroDocumento: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/public_tokens_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/public_tokens_controller').default['store']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/public_tokens_controller').default['store']>>>
    }
  }
  'tracking.public_tokens.show': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/tracking/pedidos/:numeroDocumento/public-token'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { numeroDocumento: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/public_tokens_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/public_tokens_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/public_tokens_controller').default['show']>>>
    }
  }
  'tracking.public_tokens.destroy': {
    methods: ["DELETE"]
    pattern: '/api/v1/tracking/pedidos/:numeroDocumento/public-token'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { numeroDocumento: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/public_tokens_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/public_tokens_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/public_tokens_controller').default['destroy']>>>
    }
  }
  'admin.admin_users.index': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/admin/users'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_users_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_users_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin_users_controller').default['index']>>>
    }
  }
  'admin.admin_users.store': {
    methods: ["POST"]
    pattern: '/api/v1/admin/users'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/admin_users').adminCreateUserValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/admin_users').adminCreateUserValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_users_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_users_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin_users_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.admin_users.approve': {
    methods: ["POST"]
    pattern: '/api/v1/admin/users/:id/approve'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_users_controller').default['approve']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_users_controller').default['approve']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin_users_controller').default['approve']>>>
    }
  }
  'admin.admin_users.reject': {
    methods: ["POST"]
    pattern: '/api/v1/admin/users/:id/reject'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_users_controller').default['reject']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_users_controller').default['reject']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin_users_controller').default['reject']>>>
    }
  }
  'admin.admin_stats.users': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/admin/stats/users'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_stats_controller').default['users']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_stats_controller').default['users']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin_stats_controller').default['users']>>>
    }
  }
  'admin.admin_warehouses.index': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/admin/warehouses'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_warehouses_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_warehouses_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin_warehouses_controller').default['index']>>>
    }
  }
  'admin.admin_warehouses.show': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/admin/warehouses/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_warehouses_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_warehouses_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin_warehouses_controller').default['show']>>>
    }
  }
  'admin.admin_warehouses.store': {
    methods: ["POST"]
    pattern: '/api/v1/admin/warehouses'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_warehouses_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_warehouses_controller').default['store']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin_warehouses_controller').default['store']>>>
    }
  }
  'admin.admin_warehouses.update': {
    methods: ["PUT"]
    pattern: '/api/v1/admin/warehouses/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_warehouses_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_warehouses_controller').default['update']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin_warehouses_controller').default['update']>>>
    }
  }
  'admin.admin_warehouses.destroy': {
    methods: ["DELETE"]
    pattern: '/api/v1/admin/warehouses/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_warehouses_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_warehouses_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin_warehouses_controller').default['destroy']>>>
    }
  }
  'admin.public_tracking.metrics': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/admin/public-metrics'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/public_tracking_controller').default['metrics']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/public_tracking_controller').default['metrics']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/public_tracking_controller').default['metrics']>>>
    }
  }
  'admin.admin_erp_config.show': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/admin/erp-config'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_erp_config_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_erp_config_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin_erp_config_controller').default['show']>>>
    }
  }
  'admin.admin_erp_config.update': {
    methods: ["PUT"]
    pattern: '/api/v1/admin/erp-config'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/tracking_orders').updateErpConfigValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/tracking_orders').updateErpConfigValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_erp_config_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_erp_config_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin_erp_config_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.admin_erp_config.rotate_bridge_key': {
    methods: ["POST"]
    pattern: '/api/v1/admin/erp-config/rotate-bridge-key'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_erp_config_controller').default['rotateBridgeKey']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_erp_config_controller').default['rotateBridgeKey']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin_erp_config_controller').default['rotateBridgeKey']>>>
    }
  }
  'admin.admin_erp_config.test_connection': {
    methods: ["POST"]
    pattern: '/api/v1/admin/erp-config/test-connection'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_erp_config_controller').default['testConnection']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_erp_config_controller').default['testConnection']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin_erp_config_controller').default['testConnection']>>>
    }
  }
  'fleet.fleet.stats': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/fleet/stats'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/fleet_controller').default['stats']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/fleet_controller').default['stats']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/fleet_controller').default['stats']>>>
    }
  }
  'fleet.fleet.active_shifts': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/fleet/shifts/active'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/fleet_controller').default['activeShifts']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/fleet_controller').default['activeShifts']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/fleet_controller').default['activeShifts']>>>
    }
  }
  'fleet.fleet.current_shift': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/fleet/shifts/current'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/fleet_controller').default['currentShift']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/fleet_controller').default['currentShift']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/fleet_controller').default['currentShift']>>>
    }
  }
  'fleet.fleet.start_shift': {
    methods: ["POST"]
    pattern: '/api/v1/fleet/shifts/start'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/fleet').startDriverShiftValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/fleet').startDriverShiftValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/fleet_controller').default['startShift']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/fleet_controller').default['startShift']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/fleet_controller').default['startShift']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'fleet.fleet.end_shift': {
    methods: ["POST"]
    pattern: '/api/v1/fleet/shifts/end'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/fleet_controller').default['endShift']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/fleet_controller').default['endShift']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/fleet_controller').default['endShift']>>>
    }
  }
  'fleet.fleet.vehicle_panel': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/fleet/vehicles/:id/panel'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/fleet_controller').default['vehiclePanel']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/fleet_controller').default['vehiclePanel']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/fleet_controller').default['vehiclePanel']>>>
    }
  }
  'fleet.fleet.update_vehicle_status': {
    methods: ["PATCH"]
    pattern: '/api/v1/fleet/vehicles/:id/status'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/fleet').updateVehicleStatusValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/fleet').updateVehicleStatusValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/fleet_controller').default['updateVehicleStatus']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/fleet_controller').default['updateVehicleStatus']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/fleet_controller').default['updateVehicleStatus']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'fleet.fleet.create_vehicle': {
    methods: ["POST"]
    pattern: '/api/v1/fleet/vehicles'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/fleet').createVehicleValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/fleet').createVehicleValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/fleet_controller').default['createVehicle']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/fleet_controller').default['createVehicle']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/fleet_controller').default['createVehicle']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'fleet.fleet.create_expense': {
    methods: ["POST"]
    pattern: '/api/v1/fleet/expenses'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/fleet').createVehicleExpenseValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/fleet').createVehicleExpenseValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/fleet_controller').default['createExpense']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/fleet_controller').default['createExpense']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/fleet_controller').default['createExpense']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'public.public_tracking.track': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/public/track/:token'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { token: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/public_tracking_controller').default['track']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/public_tracking_controller').default['track']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/public_tracking_controller').default['track']>>>
    }
  }
  'public.public_tracking.location': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/public/track/:token/location'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { token: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/public_tracking_controller').default['location']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/public_tracking_controller').default['location']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/public_tracking_controller').default['location']>>>
    }
  }
  'public.public_tracking.timeline': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/public/track/:token/timeline'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { token: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/public_tracking_controller').default['timeline']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/public_tracking_controller').default['timeline']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/public_tracking_controller').default['timeline']>>>
    }
  }
  'internal.internal_corporate_orders.from_corporate': {
    methods: ["POST"]
    pattern: '/api/v1/internal/orders/from-corporate'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/internal_corporate_orders_controller').default['fromCorporate']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/internal_corporate_orders_controller').default['fromCorporate']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/internal_corporate_orders_controller').default['fromCorporate']>>>
    }
  }
}

export namespace Route {
  export type Request<Name extends keyof typeof routes> = RouteWithRegistry.Request<typeof routes, Name>
  export type Response<Name extends keyof typeof routes> = RouteWithRegistry.Response<typeof routes, Name>
  export type Params<Name extends keyof typeof routes> = RouteWithRegistry.Params<typeof routes, Name>
  export type Body<Name extends keyof typeof routes> = RouteWithRegistry.Body<typeof routes, Name>
  export type Query<Name extends keyof typeof routes> = RouteWithRegistry.Query<typeof routes, Name>
  export type Error<Name extends keyof typeof routes> = RouteWithRegistry.Error<typeof routes, Name>
}

export namespace Path {
  export type Request<M extends Method, P extends PatternsByMethod<typeof routes, M>> =
    PathWithRegistry.Request<typeof routes, M, P>
  export type Response<M extends Method, P extends PatternsByMethod<typeof routes, M>> =
    PathWithRegistry.Response<typeof routes, M, P>
  export type Params<M extends Method, P extends PatternsByMethod<typeof routes, M>> =
    PathWithRegistry.Params<typeof routes, M, P>
  export type Body<M extends Method, P extends PatternsByMethod<typeof routes, M>> =
    PathWithRegistry.Body<typeof routes, M, P>
  export type Query<M extends Method, P extends PatternsByMethod<typeof routes, M>> =
    PathWithRegistry.Query<typeof routes, M, P>
  export type Error<M extends Method, P extends PatternsByMethod<typeof routes, M>> =
    PathWithRegistry.Error<typeof routes, M, P>
}
