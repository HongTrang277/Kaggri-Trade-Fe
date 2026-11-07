import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router, ActivatedRoute } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/auth/auth.service';
import { PurchaseService } from '../../features/trade/purchase.service';
import { CartService } from '../../features/buyer/services/cart.service';

@Component({
  selector: 'app-storefront-layout',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: './storefront-layout.component.html',
  styleUrl: './storefront-layout.component.scss',
})
export class StorefrontLayoutComponent {
  readonly authService = inject(AuthService);
  readonly cartService = inject(CartService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  isUserDropdownOpen = signal(false);
  searchKeyword = signal('');

  constructor() {
    void inject(PurchaseService).resume();
    this.route.queryParams.pipe(takeUntilDestroyed()).subscribe((params) => {
      this.searchKeyword.set(params['q'] || '');
    });
  }

  toggleUserDropdown(): void {
    this.isUserDropdownOpen.update((v) => !v);
  }

  get isPreviewPage(): boolean {
    return /\/buyer\/(subscriptions|dispute)/.test(this.router.url);
  }

  onSearch(): void {
    const q = this.searchKeyword().trim();
    this.router.navigate(['/buyer/catalog'], { queryParams: q ? { q } : {} });
  }

  onLogout(): void {
    this.authService.logout();
    this.isUserDropdownOpen.set(false);
    this.router.navigate(['/auth/login']);
  }
}
