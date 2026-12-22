import { roleGuard } from './core/auth/role.guard';
import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: 'auth',
    loadChildren: () => import('./features/auth/auth.routes').then(m => m.AUTH_ROUTES)
  },
  {
    path: 'buyer',
    loadChildren: () => import('./features/buyer/buyer.routes').then(m => m.BUYER_ROUTES)
  },
  {
    path: 'vendor',
    canActivate: [roleGuard(['vendor'])],
    loadChildren: () => import('./features/vendor/vendor.routes').then(m => m.VENDOR_ROUTES)
  },
  {
    path: 'admin',
    canActivate: [roleGuard(['admin'])],
    loadChildren: () => import('./features/admin/admin.routes').then(m => m.ADMIN_ROUTES)
  },
  {
    path: '',
    pathMatch: 'full',
    title: 'Kaggri Trade · Sàn Giao Dịch Nông Sản B2B',
    loadComponent: () => import('./features/landing/landing.component').then(m => m.LandingComponent)
  },
  {
    path: '**',
    redirectTo: ''
  }
];
