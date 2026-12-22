import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { catchError, of } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { CartService } from '../../features/buyer/services/cart.service';

@Component({
  selector: 'app-storefront-layout',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: './storefront-layout.component.html',
  styleUrl: './storefront-layout.component.scss'
})
export class StorefrontLayoutComponent {
  readonly authService = inject(AuthService);
  readonly cartService = inject(CartService);
  private readonly router = inject(Router);

  isMobileMenuOpen = signal(false);
  isUserDropdownOpen = signal(false);

  searchKeyword = signal('');

  constructor() {
    const user = this.authService.currentUser();
    if (user && !user.buyerProfile && !user.vendorProfile) {
      this.authService.getMyProfile().pipe(catchError(() => of(null))).subscribe();
    }
  }

  getDisplayName(): string {
    const user = this.authService.currentUser();
    if (!user) return '';
    return user.buyerProfile?.companyName || user.vendorProfile?.displayName || user.fullName;
  }

  getInitials(): string {
    const name = this.getDisplayName().trim();
    if (!name) return 'KT';
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  }

  getAccountLabel(): string {
    const user = this.authService.currentUser();
    if (!user) return '';
    const role = String(user.role || '').toLowerCase();
    if (role === 'vendor') return 'Nhà cung cấp';
    if (role === 'admin') return 'Quản trị viên';
    if (user.buyerProfile?.buyerType === 'BUSINESS') return 'Người mua · Doanh nghiệp';
    if (user.buyerProfile?.buyerType === 'INDIVIDUAL') return 'Người mua · Cá nhân';
    return 'Tài khoản Người mua';
  }

  toggleMobileMenu(): void {
    this.isMobileMenuOpen.update(v => !v);
  }

  closeMobileMenu(): void {
    this.isMobileMenuOpen.set(false);
  }

  toggleUserDropdown(): void {
    this.isUserDropdownOpen.update(v => !v);
  }

  onSearch(): void {
    const q = this.searchKeyword().trim();
    this.router.navigate(['/buyer/catalog'], q ? { queryParams: { q } } : {});
    this.isMobileMenuOpen.set(false);
  }

  async onLogout(): Promise<void> {
    await this.authService.logout();
    this.isUserDropdownOpen.set(false);
    this.router.navigate(['/auth/login']);
  }
}
