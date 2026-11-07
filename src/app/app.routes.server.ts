import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  ...[
    'buyer/cart',
    'buyer/checkout',
    'buyer/quotes',
    'buyer/orders',
    'buyer/orders/:orderId',
    'buyer/orders/:orderId/payment',
  ].map((path) => ({ path, renderMode: RenderMode.Client as const })),
  {
    path: 'buyer/product/:id',
    renderMode: RenderMode.Server,
  },
  {
    path: 'vendor/**',
    renderMode: RenderMode.Client,
  },
  {
    path: 'admin/**',
    renderMode: RenderMode.Client,
  },
  {
    path: 'buyer/profile',
    renderMode: RenderMode.Client,
  },
  {
    path: '**',
    renderMode: RenderMode.Prerender,
  },
];
