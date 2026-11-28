import { Injectable, signal, computed, inject } from '@angular/core';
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

  readonly totalShippingFee = computed<number>(() => {
    return this.uniqueVendorsCount() * 30000;
  });

  readonly grandTotal = computed<number>(() => {
    return this.subtotal() + this.totalShippingFee();
  });

  // Financials for selected items
  readonly selectedSubtotal = computed<number>(() => {
    return this.selectedItems().reduce((sum, item) => sum + item.lineSubtotalVnd, 0);
  });

  readonly selectedShippingFee = computed<number>(() => {
    return this.selectedUniqueVendorsCount() * 30000;
  });

  readonly selectedGrandTotal = computed<number>(() => {
    return this.selectedSubtotal() + this.selectedShippingFee();
  });

  // Validation status
  readonly hasInvalidItems = computed<boolean>(() => {
    return this.items().some(i => !i.isValidForCheckout);
  });

  readonly invalidItemsCount = computed<number>(() => {
    return this.items().filter(i => !i.isValidForCheckout).length;
  });

  constructor() {
    this.loadCart();
  }

  loadCart(selectOnlyItemId?: string | null): void {
    if (!this.auth.isAuthenticated()) return;
    this.isLoading.set(true);
    this.cartApi.getCart().subscribe({
      next: (cart) => {
        this.cart.set(cart);
        this.isLoading.set(false);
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
        this.isLoading.set(false);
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
    if (!this.auth.isAuthenticated()) {
      this.notification.warning('Vui lòng đăng nhập tài khoản Người mua (Buyer) để thêm sản phẩm vào giỏ hàng.', 'Chưa đăng nhập');
      this.router.navigate(['/auth/login'], { queryParams: { returnUrl: this.router.url } });
      return;
    }

    const productId = typeof productOrId === 'string' ? productOrId : productOrId.id;
    const name = typeof productOrId === 'object' ? productOrId.name : '';

    this.isLoading.set(true);
    this.cartApi.addItem({ productId, quantity }).subscribe({
      next: (updatedCart) => {
        this.cart.set(updatedCart);
        this.isLoading.set(false);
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
        this.isLoading.set(false);
        const msg = err.error?.error?.message || err.message || 'Không thể thêm sản phẩm vào giỏ hàng';
        this.notification.error(msg, 'Lỗi thêm giỏ hàng');
      }
    });
  }

  buyNow(productOrId: Product | { id: string; name?: string; unit?: string } | string, quantity = 1): void {
    if (!this.auth.isAuthenticated()) {
      this.notification.warning('Vui lòng đăng nhập tài khoản Người mua (Buyer) để mua sản phẩm.', 'Chưa đăng nhập');
      this.router.navigate(['/auth/login'], { queryParams: { returnUrl: this.router.url } });
      return;
    }

    const productId = typeof productOrId === 'string' ? productOrId : productOrId.id;

    this.isLoading.set(true);
    this.cartApi.addItem({ productId, quantity }).subscribe({
      next: (updatedCart) => {
        this.cart.set(updatedCart);
        this.isLoading.set(false);
        const item = updatedCart.items.find(i => i.productId === productId);
        if (item) {
          this.selectedItemIds.set(new Set([item.id]));
          this.router.navigate(['/buyer/checkout'], { queryParams: { buyNowItemId: item.id } });
          return;
        }
        this.router.navigate(['/buyer/checkout']);
      },
      error: (err) => {
        this.isLoading.set(false);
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

    this.isLoading.set(true);
    this.cartApi.updateItem(itemId, { quantity: num }).subscribe({
      next: (updatedCart) => {
        this.cart.set(updatedCart);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        const msg = err.error?.error?.message || err.message || 'Không thể cập nhật số lượng';
        this.notification.error(msg, 'Lỗi cập nhật');
      }
    });
  }

  removeItem(itemId: string): void {
    this.isLoading.set(true);
    this.cartApi.removeItem(itemId).subscribe({
      next: (updatedCart) => {
        this.cart.set(updatedCart);
        this.isLoading.set(false);
        const current = new Set(this.selectedItemIds());
        current.delete(itemId);
        this.selectedItemIds.set(current);
        this.notification.info('Đã xóa sản phẩm khỏi giỏ hàng.', 'Giỏ hàng');
      },
      error: (err) => {
        this.isLoading.set(false);
        const msg = err.error?.error?.message || err.message || 'Không thể xóa sản phẩm';
        this.notification.error(msg, 'Lỗi xóa sản phẩm');
      }
    });
  }

  clearCart(): void {
    this.isLoading.set(true);
    this.cartApi.clearCart().subscribe({
      next: (emptyCart) => {
        this.cart.set(emptyCart);
        this.selectedItemIds.set(new Set());
        this.isLoading.set(false);
        this.notification.info('Đã xóa sạch toàn bộ giỏ hàng.', 'Giỏ hàng');
      },
      error: (err) => {
        this.isLoading.set(false);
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
