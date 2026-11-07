import { Injectable, inject, signal, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { CartService } from '../buyer/services/cart.service';
import { ToastService } from '../../shared/components/toast/toast.service';
import { Product } from '../../shared/models/product.model';
import { quantityError, SaleUnit } from './trade.models';
interface Intent {
  productId: string;
  quantity: number;
  buyNow: boolean;
  returnUrl: string;
  expiresAt: number;
}
@Injectable({ providedIn: 'root' })
export class PurchaseService {
  private auth = inject(AuthService);
  private cart = inject(CartService);
  private router = inject(Router);
  private toast = inject(ToastService);
  private browser = isPlatformBrowser(inject(PLATFORM_ID));
  readonly busy = signal(false);
  private key = 'kaggri_purchase_intent';
  async buy(product: Product, quantity: number, buyNow = false): Promise<void> {
    if (!this.browser || this.busy() || this.cart.busy()) return;
    const error = quantityError(
      quantity,
      (product.saleUnit || 'KG') as SaleUnit,
      product.minOrderQty,
    );
    if (error) {
      this.toast.warning(error);
      return;
    }
    const user = this.auth.currentUser();
    if (user && user.role.toLowerCase() !== 'buyer') {
      this.toast.warning('Vui lòng dùng tài khoản người mua để đặt hàng.');
      return;
    }
    const intent: Intent = {
      productId: product.id,
      quantity,
      buyNow,
      returnUrl: this.router.url,
      expiresAt: Date.now() + 15 * 60_000,
    };
    if (!user) {
      sessionStorage.setItem(this.key, JSON.stringify(intent));
      await this.router.navigate(['/auth/login'], { queryParams: { returnUrl: '/buyer/cart' } });
      return;
    }
    await this.perform(intent);
  }
  async resume(): Promise<boolean> {
    if (!this.browser || this.busy()) return false;
    const raw = sessionStorage.getItem(this.key);
    if (!raw) return false;
    sessionStorage.removeItem(this.key);
    let intent: Intent;
    try {
      intent = JSON.parse(raw);
    } catch {
      return false;
    }
    if (
      !intent.productId ||
      !Number.isFinite(intent.quantity) ||
      intent.quantity <= 0 ||
      intent.expiresAt < Date.now()
    )
      return false;
    if (this.auth.currentUser()?.role.toLowerCase() !== 'buyer') {
      this.toast.warning('Ý định mua chưa được thực hiện. Vui lòng dùng tài khoản người mua.');
      return false;
    }
    await this.perform(intent, true);
    return true;
  }
  private async perform(intent: Intent, resumed = false) {
    this.busy.set(true);
    try {
      const cart = await this.cart.add(intent.productId, intent.quantity);
      if (!cart) {
        this.toast.warning(this.cart.error() || 'Hãy kiểm tra lại giỏ trước khi thêm lần nữa.');
        if (resumed) await this.router.navigate(['/buyer/cart']);
        return;
      }
      const line = cart.items.find((i) => i.productId === intent.productId);
      if (intent.buyNow && line)
        await this.router.navigate(['/buyer/checkout'], { queryParams: { items: line.id } });
      else {
        this.toast.success('Đã thêm vào giỏ hàng.');
        if (resumed)
          await this.router.navigateByUrl(
            intent.returnUrl.startsWith('/buyer/') ? intent.returnUrl : '/buyer/cart',
          );
      }
    } finally {
      this.busy.set(false);
    }
  }
}
