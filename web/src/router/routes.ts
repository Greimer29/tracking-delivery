import type { RouteRecordRaw } from 'vue-router'

const routes: RouteRecordRaw[] = [
  { path: '/login', name: 'login', component: () => import('pages/LoginPage.vue'), meta: { public: true } },
  {
    path: '/track/:token',
    name: 'public-track',
    component: () => import('pages/PublicTrackPage.vue'),
    meta: { public: true },
  },
  {
    path: '/',
    component: () => import('layouts/MainLayout.vue'),
    children: [
      { path: '', name: 'home', redirect: { name: 'orders' } },
      {
        path: 'dashboard',
        name: 'dashboard',
        component: () => import('pages/DashboardPage.vue'),
        meta: { roles: ['admin', 'supervisor'] },
      },
      { path: 'pedidos', name: 'orders', component: () => import('pages/OrdersPage.vue') },
      {
        path: 'pedidos/:numeroDocumento',
        name: 'order-detail',
        component: () => import('pages/OrderDetailPage.vue'),
      },
      { path: 'turno', name: 'shift', component: () => import('pages/ShiftPage.vue'), meta: { roles: ['driver'] } },
      { path: 'flota', alias: '/vehiculos', name: 'fleet', component: () => import('pages/FleetPage.vue') },
      {
        path: 'reportes',
        name: 'reports',
        component: () => import('pages/ReportsPage.vue'),
        meta: { roles: ['admin', 'supervisor'] },
      },
      {
        path: 'usuarios',
        name: 'users',
        component: () => import('pages/UsersPage.vue'),
        meta: { roles: ['admin'] },
      },
      {
        path: 'perfil',
        name: 'profile',
        component: () => import('pages/ProfilePage.vue'),
      },
      {
        path: 'configuracion/erp',
        name: 'erp-config',
        component: () => import('pages/ErpConfigPage.vue'),
        meta: { roles: ['admin'] },
      },
    ],
  },
  { path: '/:catchAll(.*)*', component: () => import('pages/NotFoundPage.vue'), meta: { public: true } },
]

export default routes
