import { Injectable, signal, computed, inject, effect, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { CartApiService } from '../../../core/services/cart-api.service';
import { AuthService } from '../../../core/auth/auth.service';
import { ToastService } from '../../../shared/components/toast/toast.service';
import { Cart, CartItem, CartVendorGroup } from '../../../shared/models/cart.model';
import { Product } from '../../../shared/models/product.model';

@Injectable({
  providedIn: 'root'
})
export class CartService {
  private readonly cartApi = inject(CartApiService);
  private readonly auth = inject(AuthService);
  private readonly notification = inject(ToastService);
  private readonly router = inject(Router);

  // Core State
  readonly cart = signal<Cart | null>(null);
  readonly isLoading = signal<boolean>(false);
  readonly selectedItemIds = signal<Set<string>>(new Set());

  // Derived signals matching BE Module 4
  readonly items = computed<CartItem[]>(() => this.cart()?.items || []);
  readonly totalItemsCount = computed<number>(() => {
    return this.items().reduce((sum, item) => sum + item.quantity, 0);
  });
  readonly uniqueProductsCount = computed<number>(() => this.items().length);

  // Group by Vendor (Nhà cung cấp)
  readonly vendorGroups = computed<CartVendorGroup[]>(() => {
    const map = new Map<string, CartVendorGroup>();
    for (const item of this.items()) {
      const vId = item.vendor?.id || 'unknown';
      const vName = item.vendor?.displayName || 'Nhà cung cấp';
      if (!map.has(vId)) {
        map.set(vId, {
          vendorId: vId,
          vendorDisplayName: vName,
          items: [],
          subtotalVnd: 0,
          hasInvalidItems: false
        });
      }
      const g = map.get(vId)!;
      g.items.push(item);
      g.subtotalVnd += item.lineSubtotalVnd;
      if (!item.isValidForCheckout) {
        g.hasInvalidItems = true;
      }
    }
    return Array.from(map.values());
  });

  readonly uniqueVendorsCount = computed<number>(() => this.vendorGroups().length);

  // Selected Items Filtered
  readonly selectedItems = computed<CartItem[]>(() => {
    const ids = this.selectedItemIds();
    return this.items().filter(item => ids.has(item.id));
  });

  // Group by Vendor for selected items
  readonly selectedVendorGroups = computed<CartVendorGroup[]>(() => {
    const map = new Map<string, CartVendorGroup>();
    for (const item of this.selectedItems()) {
      const vId = item.vendor?.id || 'unknown';
      const vName = item.vendor?.displayName || 'Nhà cung cấp';
      if (!map.has(vId)) {
        map.set(vId, {
          vendorId: vId,
          vendorDisplayName: vName,
          items: [],
          subtotalVnd: 0,
          hasInvalidItems: false
        });
      }
      const g = map.get(vId)!;
      g.items.push(item);
      g.subtotalVnd += item.lineSubtotalVnd;
      if (!item.isValidForCheckout) {
        g.hasInvalidItems = true;
      }
    }
    return Array.from(map.values());
  });

  readonly selectedUniqueVendorsCount = computed<number>(() => this.selectedVendorGroups().length);

  // Financials for all items
  readonly subtotal = computed<number>(() => {
    return this.items().reduce((sum, item) => sum + item.lineSubtotalVnd, 0);
  });

  // Financials for selected items
  readonly selectedSubtotal = computed<number>(() => {
    return this.selectedItems().reduce((sum, item) => sum + item.lineSubtotalVnd, 0);
  });

  // Validation status
  readonly hasInvalidItems = computed<boolean>(() => {
    return this.items().some(i => !i.isValidForCheckout);
  });

  readonly invalidItemsCount = computed<number>(() => {
    return this.items().filter(i => !i.isValidForCheckout).length;
  });

  private ownerId: string | null = null;
  private requestVersion = 0;
  private mutationInFlight = false;

  constructor() {
    effect(() => {
      const owner = this.currentBuyerId();
      if (owner === this.ownerId) return;
      untracked(() => {
        this.syncOwner(owner);
        if (owner) this.loadCart();
      });
    });
  }

  private currentBuyerId(): string | null {
    const user = this.auth.currentUser();
    return user?.role.toLowerCase() === 'buyer' ? user.id : null;
  }

  private syncOwner(owner: string | null): void {
    if (owner === this.ownerId) return;
    this.ownerId = owner;
    this.requestVersion++;
    this.mutationInFlight = false;
    this.cart.set(null);
    this.selectedItemIds.set(new Set());
    this.isLoading.set(false);
  }

  private beginRequest(mutation: boolean): number | null {
    this.syncOwner(this.currentBuyerId());
    if (!this.ownerId || this.mutationInFlight || (!mutation && this.isLoading())) return null;
    this.mutationInFlight = mutation;
    this.isLoading.set(true);
    return ++this.requestVersion;
  }

  private finishRequest(version: number): boolean {
    if (version !== this.requestVersion || this.currentBuyerId() !== this.ownerId) return false;
    this.mutationInFlight = false;
    this.isLoading.set(false);
    return true;
  }

  loadCart(selectOnlyItemId?: string | null): void {
    const version = this.beginRequest(false);
    if (version === null) return;
    this.cartApi.getCart().subscribe({
      next: (cart) => {
        if (!this.finishRequest(version)) return;
        this.cart.set(cart);
        if (selectOnlyItemId) {
          const matched = cart.items.find(i => i.id === selectOnlyItemId);
          if (matched) {
            this.selectedItemIds.set(new Set([matched.id]));
            return;
          }
        }
        // By default select all valid items
        const validIds = new Set(cart.items.filter(i => i.isValidForCheckout).map(i => i.id));
        this.selectedItemIds.set(validIds);
      },
      error: (err) => {
        if (!this.finishRequest(version)) return;
        console.warn('Chưa nạp được giỏ hàng từ BE:', err);
      }
    });
  }

  selectOnlyItem(itemId: string): void {
    const matched = this.items().find(i => i.id === itemId);
    if (matched) {
      this.selectedItemIds.set(new Set([matched.id]));
    }
  }

  addToCart(productOrId: Product | { id: string; name?: string; unit?: string } | string, quantity = 1, note?: string): void {
    if (!this.currentBuyerId()) {
      this.notification.warning('Vui lòng đăng nhập tài khoản Người mua (Buyer) để thêm sản phẩm vào giỏ hàng.', 'Chưa đăng nhập');
      this.router.navigate(['/auth/login'], { queryParams: { returnUrl: this.router.url } });
      return;
    }

    const productId = typeof productOrId === 'string' ? productOrId : productOrId.id;
    const name = typeof productOrId === 'object' ? productOrId.name : '';

    const version = this.beginRequest(true);
    if (version === null) return;
    this.cartApi.addItem({ productId, quantity }).subscribe({
      next: (updatedCart) => {
        if (!this.finishRequest(version)) return;
        this.cart.set(updatedCart);
        const item = updatedCart.items.find(i => i.productId === productId);
        if (item) {
          const current = new Set(this.selectedItemIds());
          current.add(item.id);
          this.selectedItemIds.set(current);
        }
        this.notification.success(
          `Đã thêm ${quantity} ${name ? `"${name}"` : 'sản phẩm'} vào giỏ hàng.`,
          'Thành công'
        );
      },
      error: (err) => {
        if (!this.finishRequest(version)) return;
        const msg = err.error?.error?.message || err.message || 'Không thể thêm sản phẩm vào giỏ hàng';
        this.notification.error(msg, 'Lỗi thêm giỏ hàng');
      }
    });
  }

  buyNow(productOrId: Product | { id: string; name?: string; unit?: string } | string, quantity = 1): void {
    if (!this.currentBuyerId()) {
      this.notification.warning('Vui lòng đăng nhập tài khoản Người mua (Buyer) để mua sản phẩm.', 'Chưa đăng nhập');
      this.router.navigate(['/auth/login'], { queryParams: { returnUrl: this.router.url } });
      return;
    }

    const productId = typeof productOrId === 'string' ? productOrId : productOrId.id;

    const version = this.beginRequest(true);
    if (version === null) return;
    this.cartApi.addItem({ productId, quantity }).subscribe({
      next: (updatedCart) => {
        if (!this.finishRequest(version)) return;
        this.cart.set(updatedCart);
        const item = updatedCart.items.find(i => i.productId === productId);
        if (item) {
          this.selectedItemIds.set(new Set([item.id]));
          this.router.navigate(['/buyer/checkout'], { queryParams: { buyNowItemId: item.id } });
          return;
        }
        this.router.navigate(['/buyer/checkout']);
      },
      error: (err) => {
        if (!this.finishRequest(version)) return;
        const msg = err.error?.error?.message || err.message || 'Không thể mua ngay sản phẩm';
        this.notification.error(msg, 'Lỗi mua ngay');
      }
    });
  }

  updateQuantity(itemId: string, quantity: number | null | undefined): void {
    if (quantity == null || isNaN(Number(quantity))) {
      return;
    }
    const num = Number(quantity);
    if (num <= 0) {
      this.removeItem(itemId);
      return;
    }

    const version = this.beginRequest(true);
    if (version === null) return;
    this.cartApi.updateItem(itemId, { quantity: num }).subscribe({
      next: (updatedCart) => {
        if (!this.finishRequest(version)) return;
        this.cart.set(updatedCart);
      },
      error: (err) => {
        if (!this.finishRequest(version)) return;
        const msg = err.error?.error?.message || err.message || 'Không thể cập nhật số lượng';
        this.notification.error(msg, 'Lỗi cập nhật');
      }
    });
  }

  removeItem(itemId: string): void {
    const version = this.beginRequest(true);
    if (version === null) return;
    this.cartApi.removeItem(itemId).subscribe({
      next: (updatedCart) => {
        if (!this.finishRequest(version)) return;
        this.cart.set(updatedCart);
        const current = new Set(this.selectedItemIds());
        current.delete(itemId);
        this.selectedItemIds.set(current);
        this.notification.info('Đã xóa sản phẩm khỏi giỏ hàng.', 'Giỏ hàng');
      },
      error: (err) => {
        if (!this.finishRequest(version)) return;
        const msg = err.error?.error?.message || err.message || 'Không thể xóa sản phẩm';
        this.notification.error(msg, 'Lỗi xóa sản phẩm');
      }
    });
  }

  clearCart(): void {
    const version = this.beginRequest(true);
    if (version === null) return;
    this.cartApi.clearCart().subscribe({
      next: (emptyCart) => {
        if (!this.finishRequest(version)) return;
        this.cart.set(emptyCart);
        this.selectedItemIds.set(new Set());
        this.notification.info('Đã xóa sạch toàn bộ giỏ hàng.', 'Giỏ hàng');
      },
      error: (err) => {
        if (!this.finishRequest(version)) return;
        this.notification.error('Không thể xóa giỏ hàng', 'Lỗi');
      }
    });
  }

  toggleSelectItem(itemId: string): void {
    const current = new Set(this.selectedItemIds());
    if (current.has(itemId)) {
      current.delete(itemId);
    } else {
      current.add(itemId);
    }
    this.selectedItemIds.set(current);
  }

  isItemSelected(itemId: string): boolean {
    return this.selectedItemIds().has(itemId);
  }

  selectAllItems(): void {
    const all = new Set(this.items().map(i => i.id));
    this.selectedItemIds.set(all);
  }

  deselectAllItems(): void {
    this.selectedItemIds.set(new Set());
  }

  getSelectedCartItemIds(): string[] {
    return Array.from(this.selectedItemIds());
  }

  selectValidItems(): void {
    const valid = new Set(this.items().filter(i => i.isValidForCheckout).map(i => i.id));
    this.selectedItemIds.set(valid);
  }
}
