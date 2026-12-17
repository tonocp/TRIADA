import { createRouter, createWebHistory } from 'vue-router';

declare module 'vue-router' {
  interface RouteMeta {
    app?: boolean;
  }
}

export const routes = [
  {
    path: '/',
    name: 'home',
    redirect: '/year',
  },
  {
    path: '/setup',
    name: 'setup',
    component: () => import('@/features/setup/pages/SetupPage.vue'),
  },
  {
    path: '/year',
    name: 'year',
    component: () => import('@/features/dashboard/pages/YearSummaryPage.vue'),
    meta: { app: true },
  },
  {
    path: '/month',
    name: 'month',
    component: () => import('@/features/dashboard/pages/DashboardPage.vue'),
    meta: { app: true },
  },
  {
    path: '/settings',
    name: 'settings',
    component: () => import('@/features/settings/pages/SettingsPage.vue'),
    meta: { app: true },
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'notfound',
    component: () => import('@/views/NotFoundPage.vue'),
  },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: (to, from, saved) => (to.path === from.path ? false : (saved ?? { top: 0 })),
});

export default router;
