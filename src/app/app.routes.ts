import { Routes } from '@angular/router';
import { roleGuard } from './core/auth/role.guard';

export const routes: Routes = [
  {
    path: 'admin/payments',
    loadComponent: () =>
      import('./features/trade/workspace.component').then((m) => m.OrderWorkspace),
    canActivate: [roleGuard(['admin'])],
    children: [
      {
        path: '',
        loadComponent: () => import('./features/trade/payments.page').then((m) => m.PaymentsPage),
        data: { audience: 'admin' },
      },
      {
        path: ':paymentId',
        loadComponent: () => import('./features/trade/payments.page').then((m) => m.PaymentsPage),
        data: { audience: 'admin' },
      },
    ],
  },
  {
    path: 'vendor/orders',
    loadComponent: () =>
      import('./features/trade/workspace.component').then((m) => m.OrderWorkspace),
    canActivate: [roleGuard(['vendor'])],
    children: [
      {
        path: '',
        loadComponent: () => import('./features/trade/orders.page').then((m) => m.OrdersPage),
        data: { audience: 'vendor' },
      },
      {
        path: ':vendorOrderId',
        loadComponent: () => import('./features/trade/orders.page').then((m) => m.OrdersPage),
        data: { audience: 'vendor' },
      },
    ],
  },
  {
    path: 'admin/orders',
    loadComponent: () =>
      import('./features/trade/workspace.component').then((m) => m.OrderWorkspace),
    canActivate: [roleGuard(['admin'])],
    children: [
      {
        path: '',
        loadComponent: () => import('./features/trade/orders.page').then((m) => m.OrdersPage),
        data: { audience: 'admin' },
      },
      {
        path: ':orderId',
        loadComponent: () => import('./features/trade/orders.page').then((m) => m.OrdersPage),
        data: { audience: 'admin' },
      },
    ],
  },
  {
    path: 'auth',
    loadChildren: () => import('./features/auth/auth.routes').then((m) => m.AUTH_ROUTES),
  },
  {
    path: 'buyer',
    loadChildren: () => import('./features/buyer/buyer.routes').then((m) => m.BUYER_ROUTES),
  },
  {
    path: 'vendor',
    loadChildren: () => import('./features/vendor/vendor.routes').then((m) => m.VENDOR_ROUTES),
  },
  {
    path: 'admin',
    loadChildren: () => import('./features/admin/admin.routes').then((m) => m.ADMIN_ROUTES),
  },
  {
    path: '',
    redirectTo: 'buyer/catalog',
    pathMatch: 'full',
  },
  {
    path: '**',
    redirectTo: 'buyer/catalog',
  },
];
