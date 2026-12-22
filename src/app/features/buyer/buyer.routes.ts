import { roleGuard } from '../../core/auth/role.guard';
import { Routes } from '@angular/router';
import { StorefrontLayoutComponent } from '../../layouts/storefront-layout/storefront-layout.component';
import { CatalogComponent } from './pages/catalog/catalog.component';
import { ProductDetailComponent } from './pages/product-detail/product-detail.component';
import { CartComponent } from './pages/cart/cart.component';
import { CheckoutComponent } from './pages/checkout/checkout.component';
import { OrdersComponent } from './pages/orders/orders.component';
import { DisputeComponent } from './pages/dispute/dispute.component';
import { SubscriptionsComponent } from './pages/subscriptions/subscriptions.component';
import { ProfileComponent } from './pages/profile/profile.component';
import { BuyerDebtsComponent } from './pages/debts/buyer-debts.component';
import { BuyerDebtDetailComponent } from './pages/debt-detail/buyer-debt-detail.component';
import { BuyerCreditApplyComponent } from './pages/credit-apply/buyer-credit-apply.component';

export const BUYER_ROUTES: Routes = [
  {
    path: '',
    component: StorefrontLayoutComponent,
    children: [
      {
        path: 'catalog',
        component: CatalogComponent,
        title: 'Sàn Nông Sản · Kaggri-Trade'
      },
      {
        path: 'product/:id',
        component: ProductDetailComponent,
        title: 'Chi Tiết Nông Sản · Kaggri-Trade'
      },
      {
        path: 'cart',
        canActivate: [roleGuard(['buyer'])],
        component: CartComponent,
        title: 'Giỏ Hàng Người Mua · Kaggri-Trade'
      },
      {
        path: 'checkout',
        canActivate: [roleGuard(['buyer'])],
        component: CheckoutComponent,
        title: 'Thanh Toán & Đặt Hàng · Kaggri-Trade'
      },
      {
        path: 'orders',
        canActivate: [roleGuard(['buyer'])],
        component: OrdersComponent,
        title: 'Đơn Mua Của Tôi · Kaggri-Trade'
      },
      {
        path: 'dispute',
        canActivate: [roleGuard(['buyer'])],
        component: DisputeComponent,
        title: 'Khiếu Nại & Tranh Chấp · Kaggri-Trade'
      },
      {
        path: 'subscriptions',
        canActivate: [roleGuard(['buyer'])],
        component: SubscriptionsComponent,
        title: 'Đơn Giao Định Kỳ · Kaggri-Trade'
      },
      {
        path: 'profile',
        canActivate: [roleGuard(['buyer'])],
        component: ProfileComponent,
        title: 'Hồ Sơ Doanh Nghiệp · Kaggri-Trade'
      },
      {
        path: 'debts',
        canActivate: [roleGuard(['buyer'])],
        component: BuyerDebtsComponent,
        title: 'Quản Lý Công Nợ · Kaggri-Trade'
      },
      {
        path: 'debts/:id',
        canActivate: [roleGuard(['buyer'])],
        component: BuyerDebtDetailComponent,
        title: 'Chi Tiết Khoản Nợ · Kaggri-Trade'
      },
      {
        path: 'credit/apply',
        component: BuyerCreditApplyComponent,
        title: 'Đăng Ký Hạn Mức Tín Dụng · Kaggri-Trade'
      },
      {
        path: 'market/demand',
        canActivate: [roleGuard(['buyer'])],
        data: { roleMode: 'buyer' },
        loadComponent: () =>
          import('../../shared/pages/demand-forecast/demand-forecast.component').then(
            (m) => m.DemandForecastPageComponent,
          ),
        title: 'Dự Báo Nhu Cầu Thị Trường · Kaggri-Trade'
      },
      {
        path: '',
        redirectTo: 'catalog',
        pathMatch: 'full'
      }
    ]
  }
];
