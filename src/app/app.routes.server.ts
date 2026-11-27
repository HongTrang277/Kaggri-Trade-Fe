import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  { path: 'vendor/products/:id/payment-policy', renderMode: RenderMode.Client },
  {
    path: 'buyer/product/:id',
    renderMode: RenderMode.Server
  },
  {
    path: 'buyer/debts/:id',
    renderMode: RenderMode.Server
  },
  {
    path: 'vendor/products/edit/:id',
    renderMode: RenderMode.Server
  },
  {
    path: '**',
    renderMode: RenderMode.Prerender
  }
];
