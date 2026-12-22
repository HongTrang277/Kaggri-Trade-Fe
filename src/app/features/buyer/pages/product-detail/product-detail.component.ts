import { Component, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { switchMap } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { CatalogApiService } from '../../../../core/services/catalog-api.service';
import { DebtApiService } from '../../../../core/services/debt-api.service';
import { describeBlockedReason } from '../../utils/debt-labels';
import { BuyerDataService } from '../../services/buyer-data.service';
import { CartService } from '../../services/cart.service';
import { Product, ProductImage } from '../../../../shared/models/product.model';
import { PricePipe, NumberDotPipe } from '../../../../shared/pipes/price.pipe';

@Component({
  selector: 'app-product-detail',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, PricePipe, NumberDotPipe],
  templateUrl: './product-detail.component.html',
  styleUrl: './product-detail.component.scss'
})
export class ProductDetailComponent {
  private readonly route = inject(ActivatedRoute);
  readonly auth = inject(AuthService);
  private readonly catalogApi = inject(CatalogApiService);
  private readonly debtApi = inject(DebtApiService);
  private readonly buyerData = inject(BuyerDataService);
  private readonly cartService = inject(CartService);

  product = signal<Product | undefined>(undefined);
  peerOffers = signal<Product[]>([]);
  selectedImage = signal<string>('');
  orderQty = signal<number>(100);
  quantityWarning = signal<string | null>(null);
  orderNote = signal<string>('');
  isLoading = signal(true);

  // Computed current tier unit price
  currentUnitPrice = computed(() => {
    const p = this.product();
    if (!p) return 0;
    return this.buyerData.calculateTierPrice(p, this.orderQty());
  });

  // Computed line total
  totalEstimatedAmount = computed(() => {
    return this.orderQty() * this.currentUnitPrice();
  });

  readonly credit = rxResource({
    params: () => {
      const user = this.auth.currentUser();
      const product = this.product();
      if (user?.role !== 'buyer' || !product?.publicPaymentPolicy) return undefined;
      return { buyerId: user.id, vendorId: product.vendorId };
    },
    stream: ({ params }) => this.debtApi.getBuyerCreditAccount(params.vendorId),
  });

  readonly account = computed(() => this.credit.hasValue() ? this.credit.value() : null);
  readonly creditNotice = computed(() => {
    const account = this.account();
    if (!account) return '';
    if (account.applicationStatus === 'SUBMITTED' || account.applicationStatus === 'UNDER_REVIEW') {
      if (account.status === 'NOT_APPLIED') return 'Nhà cung cấp đang xét duyệt hồ sơ hạn mức của bạn.';
    }
    if (account.status === 'NOT_APPLIED') return 'Bạn chưa có hạn mức tại nhà cung cấp này.';
    if (account.status === 'EXPIRED') return 'Hạn mức tại nhà cung cấp này đã hết hiệu lực.';
    if (account.blockedReasons.length) return describeBlockedReason(account.blockedReasons[0]).message;
    if (!account.policy?.acceptedAt) return describeBlockedReason('POLICY_NOT_ACCEPTED').message;
    if (!account.availableCreditVnd) return 'Bạn đã dùng hết hạn mức tại nhà cung cấp này.';
    return '';
  });

  // Estimate for this item only. Checkout revalidates all items grouped by vendor.
  readonly paymentTerms = computed(() => {
    const sale = this.product()?.publicPaymentPolicy;
    const account = this.account();
    const policy = account?.policy;
    if (!sale || !account || !policy || this.creditNotice() || account.status !== 'ACTIVE') return null;
    const amount = Math.round(this.totalEstimatedAmount());
    if (!Number.isSafeInteger(amount) || amount <= 0) return null;
    const shortfall = Math.max(0, amount - account.availableCreditVnd);
    const requiredBps = Number((BigInt(shortfall) * 10000n + BigInt(amount - 1)) / BigInt(amount));
    const depositBps = Math.max(requiredBps, sale.receiptDepositMinBps, policy.minReceiptDepositBps);
    const partialBps = Math.max(requiredBps, sale.partialMinUpfrontBps ?? 1, policy.minUpfrontBps);
    const partialDays = Math.min(sale.partialMaxTermDays ?? 0, policy.termDays);
    const fullDays = Math.min(sale.fullMaxTermDays ?? 0, policy.termDays);
    return {
      deposit: sale.supportedModes.includes('DEPOSIT_ON_RECEIPT') && policy.depositOnReceiptAllowed && depositBps < 10000,
      partial: sale.supportedModes.includes('PARTIAL_CREDIT') && policy.partialCreditAllowed && partialDays > 0 && partialBps < 10000,
      full: sale.supportedModes.includes('FULL_CREDIT') && policy.fullCreditAllowed && fullDays > 0 && !shortfall,
      depositBps, partialBps, partialDays, fullDays, shortfall,
    };
  });

  constructor() {
    this.route.paramMap.pipe(
      switchMap(params => {
        this.product.set(undefined);
        this.isLoading.set(true);
        return this.buyerData.getProductById(params.get('id') || 'p1');
      }),
      takeUntilDestroyed(),
    ).subscribe(p => {
      if (p) {
        this.product.set(p);
        this.selectedImage.set(p.featuredImage);
        this.orderQty.set(p.minOrderQty);
        if (p.commodityId) {
          this.catalogApi.getCatalog({ commodityId: p.commodityId, limit: 12, sort: 'priceAsc' }).subscribe({
            next: (res) => this.peerOffers.set(res.items),
            error: () => this.peerOffers.set([]),
          });
        } else {
          this.peerOffers.set([]);
        }
      }
      this.isLoading.set(false);
    });
  }

  selectGalleryImage(img: ProductImage): void {
    this.selectedImage.set(img.src);
  }

  // Fix BUY-14: Explicit quantity validation with explanation
  onQtyChange(newVal: number): void {
    const p = this.product();
    if (!p) return;

    this.quantityWarning.set(null);
    const validation = this.buyerData.validateQuantity(p, newVal);

    if (!validation.valid && validation.message) {
      this.quantityWarning.set(validation.message);
      this.orderQty.set(validation.adjustedQty);
    } else {
      this.orderQty.set(newVal);
    }
  }

  increaseQty(step = 50): void {
    const current = this.orderQty();
    this.onQtyChange(current + step);
  }

  decreaseQty(step = 50): void {
    const current = this.orderQty();
    this.onQtyChange(Math.max(0, current - step));
  }

  // Fix BUY-01: Add to cart stays on page and alerts
  addToCart(): void {
    const p = this.product();
    if (!p) return;

    this.cartService.addToCart(p, this.orderQty(), this.orderNote());
  }

  // Buy Now: Add/select only this product and proceed to Checkout
  buyNow(): void {
    const p = this.product();
    if (!p) return;

    this.cartService.buyNow(p, this.orderQty());
  }
}

