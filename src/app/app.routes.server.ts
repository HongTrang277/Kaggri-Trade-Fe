import { RenderMode, ServerRoute } from '@angular/ssr';

// The shared authentication session is available only in the browser. Run protected route guards there.
export const serverRoutes: ServerRoute[] = [
  { path: '', renderMode: RenderMode.Client },
  { path: 'admin/**', renderMode: RenderMode.Client },
  { path: 'vendor/**', renderMode: RenderMode.Client },
  { path: 'buyer/product/:id', renderMode: RenderMode.Server },
  { path: 'buyer/**', renderMode: RenderMode.Client },
  { path: '**', renderMode: RenderMode.Prerender }
];
