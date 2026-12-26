import { Routes } from '@angular/router';
import { VendorLayoutComponent } from '../../layouts/vendor-layout/vendor-layout.component';

export const VENDOR_ROUTES: Routes = [
  {
    path: '',
    component: VendorLayoutComponent,
    children: [
      {
        path: 'dashboard',
        loadComponent: () => import('../../shared/overview.component').then(m => m.OverviewComponent)
      },
      {
        path: 'products',
        loadComponent: () => import('./pages/products/products.component').then(m => m.VendorProductsComponent)
      },
      {
        path: 'products/new',
        loadComponent: () => import('./pages/product-edit/product-edit.component').then(m => m.VendorProductEditComponent)
      },
      {
        path: 'products/edit/:id',
        loadComponent: () => import('./pages/product-edit/product-edit.component').then(m => m.VendorProductEditComponent)
      },
      {
        path: 'orders',
        loadComponent: () => import('./pages/orders/orders.component').then(m => m.VendorOrdersComponent)
      },
      {
        path: 'inventory',
        loadComponent: () => import('./pages/inventory/inventory.component').then(m => m.VendorInventoryComponent)
      },
      {
        path: 'supply-plan',
        loadComponent: () => import('./pages/supply-plan/supply-plan.component').then(m => m.VendorSupplyPlanComponent)
      },
      {
        path: 'subscriptions',
        loadComponent: () => import('./pages/subscriptions/subscriptions.component').then(m => m.VendorSubscriptionsComponent)
      },
      {
        path: 'disputes',
        loadComponent: () => import('./pages/disputes/disputes.component').then(m => m.VendorDisputesComponent)
      },
      {
        path: 'settlement',
        loadComponent: () => import('./pages/settlement/settlement.component').then(m => m.VendorSettlementComponent)
      },
      {
        path: 'finance',
        loadComponent: () => import('./pages/settlement/settlement.component').then(m => m.VendorSettlementComponent)
      },
      {
        path: 'credit-applications',
        data: { creditScope: 'vendor' },
        loadComponent: () => import('../admin/pages/credit-applications/credit-applications.component').then(m => m.AdminCreditApplicationsComponent)
      },
      {
        path: 'credit-accounts',
        data: { creditScope: 'vendor' },
        loadComponent: () => import('../admin/pages/credit-accounts/credit-accounts.component').then(m => m.AdminCreditAccountsComponent)
      },
      {
        path: 'payment-policy',
        loadComponent: () => import('./pages/payment-policy/payment-policy.component').then(m => m.VendorPaymentPolicyComponent)
      },
      {
        path: 'products/:id/payment-policy',
        loadComponent: () => import('./pages/payment-policy/payment-policy.component').then(m => m.VendorPaymentPolicyComponent)
      },
      {
        path: 'documents',
        data: { signerRole: 'VENDOR' },
        loadComponent: () => import('../../shared/pages/signing-documents/signing-documents.component').then(m => m.SigningDocumentsComponent)
      },
      {
        path: 'documents/verify',
        data: { signerRole: 'VENDOR' },
        loadComponent: () => import('../../shared/pages/document-verification/document-verification.component').then(m => m.DocumentVerificationComponent)
      },
      {
        path: 'onboarding',
        loadComponent: () => import('./pages/onboarding/onboarding.component').then(m => m.VendorOnboardingComponent)
      },
      {
        path: 'market/demand',
        data: { roleMode: 'vendor' },
        loadComponent: () =>
          import('../../shared/pages/demand-forecast/demand-forecast.component').then(
            (m) => m.DemandForecastPageComponent,
          ),
        title: 'Dự Báo Nhu Cầu Cửa Hàng · Kaggri-Trade'
      },
      {
        path: '',
        redirectTo: 'dashboard',
        pathMatch: 'full'
      }
    ]
  }
];
