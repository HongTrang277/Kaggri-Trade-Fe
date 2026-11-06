import { Injectable, signal, computed, inject } from '@angular/core';
import { Product } from '../../../shared/models/product.model';
import { CartItem, VendorCartGroup } from '../../../shared/models/order.model';
import { BuyerDataService } from './buyer-data.service';
import { ToastService } from '../../../shared/components/toast/toast.service';
import { StorageService } from '../../../core/services/storage.service';

@Injectable({
  providedIn: 'root',
})
export class CartService {
  private readonly buyerData = inject(BuyerDataService);
  private readonly notification = inject(ToastService);
  private readonly storage = inject(StorageService);

  private readonly STORAGE_KEY = 'kaggri_buyer_cart';

  // Signals
  readonly items = signal<CartItem[]>(this.loadInitialCart());

  // Total quantity of items in cart (for Header Badge - Fix BUY-03)
  readonly totalItemsCount = computed(() => {
    return this.items().reduce((sum, item) => sum + item.quantity, 0);
  });

  // Distinct products count in cart
  readonly uniqueProductsCount = computed(() => this.items().length);

  // Group by Vendor (Người bán) - Fix BUY-31 (Unique vendor count)
  readonly vendorGroups = computed<VendorCartGroup[]>(() => {
    const map = new Map<string, VendorCartGroup>();

    for (const item of this.items()) {
      const vId = item.product.vendorId || 'v1';
      const vendor = item.product.vendor;
      const vName = vendor?.name || 'Hợp tác xã Nông sản';
      const vShort = vendor?.shortName || 'Người bán';
      const vAvatar = vendor?.avatarCode || 'NB';

      if (!map.has(vId)) {
        map.set(vId, {
          vendorId: vId,
          vendorName: vName,
          vendorShortName: vShort,
          vendorAvatarCode: vAvatar,
          items: [],
          subtotal: 0,
          shippingFee: 250000, // Tiêu chuẩn xe tải giao tận kho B2B
          total: 0,
        });
      }

      const group = map.get(vId)!;
      group.items.push(item);
      group.subtotal += item.totalPrice;
      group.total = group.subtotal + group.shippingFee;
    }

    return Array.from(map.values());
  });

  // Distinct vendors count
  readonly uniqueVendorsCount = computed(() => this.vendorGroups().length);

  // Total amount
  readonly subtotal = computed(() => {
    return this.items().reduce((sum, item) => sum + item.totalPrice, 0);
  });

  readonly totalShippingFee = computed(() => {
    return this.vendorGroups().reduce((sum, g) => sum + g.shippingFee, 0);
  });

  readonly grandTotal = computed(() => {
    return this.subtotal() + this.totalShippingFee();
  });

  private loadInitialCart(): CartItem[] {
    const saved = this.storage.getItem<CartItem[]>(this.STORAGE_KEY);
    return Array.isArray(saved) ? saved : [];
  }

  // Fix BUY-01: Add to cart and stay on current page with toast notification
  addToCart(
    product: Product,
    quantity: number,
    note?: string,
    isPreorder = false,
    preorderDate?: string,
  ): void {
    const tierPrice = this.buyerData.calculateTierPrice(product, quantity);
    const existingIndex = this.items().findIndex((i) => i.product.id === product.id);

    if (existingIndex > -1) {
      // Update quantity
      const updated = [...this.items()];
      const newQty = updated[existingIndex].quantity + quantity;
      const newTierPrice = this.buyerData.calculateTierPrice(product, newQty);

      updated[existingIndex] = {
        ...updated[existingIndex],
        quantity: newQty,
        selectedTierPrice: newTierPrice,
        totalPrice: newQty * newTierPrice,
        note: note || updated[existingIndex].note,
      };
      this.items.set(updated);
    } else {
      const newItem: CartItem = {
        product,
        quantity,
        selectedTierPrice: tierPrice,
        totalPrice: quantity * tierPrice,
        note,
        isPreorder,
        preorderDeliveryDate: preorderDate,
      };
      this.items.set([...this.items(), newItem]);
    }

    this.persist();
    this.notification.success(
      `Đã thêm ${quantity} ${product.unit} "${product.name}" vào giỏ hàng.`,
      'Thêm vào giỏ thành công',
    );
  }

  updateQuantity(productId: string, quantity: number): void {
    const item = this.items().find((i) => i.product.id === productId);
    if (!item) return;

    const validation = this.buyerData.validateQuantity(item.product, quantity);
    const targetQty = validation.adjustedQty;
    const tierPrice = this.buyerData.calculateTierPrice(item.product, targetQty);

    const updated = this.items().map((i) => {
      if (i.product.id === productId) {
        return {
          ...i,
          quantity: targetQty,
          selectedTierPrice: tierPrice,
          totalPrice: targetQty * tierPrice,
        };
      }
      return i;
    });

    this.items.set(updated);
    this.persist();

    if (validation.message) {
      this.notification.warning(validation.message, 'Điều chỉnh số lượng');
    }
  }

  // Fix BUY-19: Inline note update (no window.prompt)
  updateNote(productId: string, note: string): void {
    const updated = this.items().map((i) => {
      if (i.product.id === productId) {
        return { ...i, note: note.trim() };
      }
      return i;
    });
    this.items.set(updated);
    this.persist();
    this.notification.info('Đã lưu ghi chú cho sản phẩm', 'Ghi chú đơn hàng');
  }

  removeItem(productId: string): void {
    const filtered = this.items().filter((i) => i.product.id !== productId);
    this.items.set(filtered);
    this.persist();
    this.notification.info('Đã xóa mặt hàng khỏi giỏ.', 'Cập nhật giỏ hàng');
  }

  clearCart(): void {
    this.items.set([]);
    this.persist();
  }

  private persist(): void {
    this.storage.setItem(this.STORAGE_KEY, this.items());
  }
}
