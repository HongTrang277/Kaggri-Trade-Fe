import { Routes } from '@angular/router';
import { roleGuard } from '../../core/auth/role.guard';
import { OrdersPage } from '../trade/orders.page';
import { QuotesPage } from '../trade/quotes.page';
import { StorefrontLayoutComponent } from '../../layouts/storefront-layout/storefront-layout.component';
import { CatalogComponent } from './pages/catalog/catalog.component';
import { ProductDetailComponent } from './pages/product-detail/product-detail.component';
import { CartComponent } from './pages/cart/cart.component';
import { CheckoutComponent } from './pages/checkout/checkout.component';

import { DisputeComponent } from './pages/dispute/dispute.component';
import { SubscriptionsComponent } from './pages/subscriptions/subscriptions.component';
import { ProfileComponent } from './pages/profile/profile.component';

export const BUYER_ROUTES: Routes = [
  {
    path: '',
    component: StorefrontLayoutComponent,
    children: [
      {
        path: 'catalog',
        component: CatalogComponent,
        title: 'Sàn nông sản · Kaggri-Trade',
      },
      {
        path: 'product/:id',
        component: ProductDetailComponent,
        title: 'Chi tiết nông sản · Kaggri-Trade',
      },
      {
        path: 'cart',
        canActivate: [roleGuard(['buyer'])],
        component: CartComponent,
        title: 'Giỏ hàng người mua · Kaggri-Trade',
      },
      {
        path: 'checkout',
        canActivate: [roleGuard(['buyer'])],
        component: CheckoutComponent,
        title: 'Thanh toán & đặt hàng · Kaggri-Trade',
      },
      {
        path: 'orders',
        canActivate: [roleGuard(['buyer'])],
        component: OrdersPage,
        data: { audience: 'buyer' },
        title: 'Đơn mua của tôi · Kaggri-Trade',
      },
      {
        path: 'orders/:orderId',
        component: OrdersPage,
        data: { audience: 'buyer' },
        canActivate: [roleGuard(['buyer'])],
      },
      { path: 'quotes', component: QuotesPage, canActivate: [roleGuard(['buyer'])] },
      {
        path: 'orders/:orderId/payment',
        loadComponent: () => import('../trade/payments.page').then((m) => m.PaymentsPage),
        canActivate: [roleGuard(['buyer'])],
        title: 'Thanh toán đơn hàng · Kaggri-Trade',
      },
      {
        path: 'dispute',
        component: DisputeComponent,
        title: 'Khiếu nại & Tranh chấp · Kaggri-Trade',
      },
      {
        path: 'subscriptions',
        component: SubscriptionsComponent,
        title: 'Đơn giao định kỳ · Kaggri-Trade',
      },
      {
        path: 'profile',
        component: ProfileComponent,
        title: 'Hồ sơ doanh nghiệp · Kaggri-Trade',
      },
      {
        path: '',
        redirectTo: 'catalog',
        pathMatch: 'full',
      },
    ],
  },
];
