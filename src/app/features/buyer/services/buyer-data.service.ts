import { Injectable, inject } from '@angular/core';
import { Observable, of, EMPTY, expand, reduce } from 'rxjs';
import { map, catchError } from 'rxjs/operators';
import { Product, VendorSummary, ProductCategory } from '../../../shared/models/product.model';
import { PaymentMethod } from '../../../shared/models/order.model';
import { CatalogApiService, CatalogQuery } from '../../../core/services/catalog-api.service';

@Injectable({
  providedIn: 'root',
})
export class BuyerDataService {
  private readonly catalogApi = inject(CatalogApiService);

  private cachedProducts: Product[] = [];

  private readonly paymentMethods: PaymentMethod[] = [
    {
      id: 'escrow_bank_transfer',
      title: 'Chuyển khoản ký quỹ sàn Kaggri-Trade',
      name: 'Chuyển khoản ký quỹ sàn Kaggri-Trade',
      description:
        'Tiền được phong tỏa an toàn qua hệ thống Escrow và chỉ giải ngân sau khi nhận hàng',
      type: 'escrow',
      isDefault: true,
      badge: 'Bảo vệ kép 100%',
    },
    {
      id: 'b2b_credit_line',
      title: 'Hạn mức công nợ doanh nghiệp (B2B Credit)',
      name: 'Hạn mức công nợ doanh nghiệp (B2B Credit)',
      description:
        'Thanh toán trả chậm theo chu kỳ NET 15 hoặc NET 30 dành cho pháp nhân đã thẩm định',
      type: 'credit',
      isDefault: false,
      badge: 'NET 15 / NET 30',
    },
  ];

  /**
   * Lấy danh mục sản phẩm từ API BE
   */
  getCategories(): Observable<ProductCategory[]> {
    return this.catalogApi.getCategories();
  }

  /**
   * Lấy danh sách sản phẩm công khai từ Backend GET /products
   */
  getProducts(query?: CatalogQuery): Observable<Product[]> {
    return this.catalogApi.getCatalog(query).pipe(
      map((res) => {
        this.cachedProducts = res.items;
        return res.items;
      }),
      catchError((err) => {
        console.error('Lỗi khi tải danh mục sản phẩm từ Backend:', err);
        return of([]);
      }),
    );
  }

  // Read all public pages for the current demo catalogue; never private/draft products.
  getPublicProducts(): Observable<Product[]> {
    return this.catalogApi.getCatalog({ page: 1, limit: 100 }).pipe(
      expand((result) =>
        result.pagination && result.pagination.page < result.pagination.pages
          ? this.catalogApi.getCatalog({ page: result.pagination.page + 1, limit: 100 })
          : EMPTY,
      ),
      reduce((products, result) => [...products, ...result.items], [] as Product[]),
      map((products) => {
        this.cachedProducts = products;
        return products;
      }),
    );
  }

  /**
   * Lấy chi tiết sản phẩm theo slug hoặc ID từ Backend GET /products/:slug
   */
  getProductById(idOrSlug: string): Observable<Product | undefined> {
    // Thử tìm trong cache trước
    const cached = this.cachedProducts.find((p) => p.id === idOrSlug || p.slug === idOrSlug);
    if (cached) {
      return of(cached);
    }

    return this.catalogApi.getProductDetail(idOrSlug).pipe(
      map((p) => p),
      catchError((err) => {
        console.error(`Lỗi khi tải sản phẩm ${idOrSlug} từ Backend:`, err);
        return of(undefined);
      }),
    );
  }

  /**
   * Lấy danh sách đối tác sản xuất từ các sản phẩm công khai
   */
  getVendors(): Observable<VendorSummary[]> {
    if (this.cachedProducts.length > 0) {
      return of(this.extractVendors(this.cachedProducts));
    }

    return this.getProducts().pipe(map((products) => this.extractVendors(products)));
  }

  private extractVendors(products: Product[]): VendorSummary[] {
    const vendorMap = new Map<string, VendorSummary>();
    for (const p of products) {
      if (p.vendor && p.vendor.id && !vendorMap.has(p.vendor.id)) {
        vendorMap.set(p.vendor.id, p.vendor);
      }
    }
    return Array.from(vendorMap.values());
  }

  getPaymentMethods(): Observable<PaymentMethod[]> {
    return of(this.paymentMethods);
  }

  calculateTierPrice(product: Product, quantity: number): number {
    if (!product.priceTiers || product.priceTiers.length === 0) {
      return product.unitPriceVnd || product.basePrice;
    }
    for (const tier of product.priceTiers) {
      if (quantity >= tier.minQty) {
        if (tier.maxQty === null || quantity <= tier.maxQty) {
          return tier.unitPrice;
        }
      }
    }
    return product.priceTiers[product.priceTiers.length - 1].unitPrice;
  }

  validateQuantity(
    product: Product,
    quantity: number,
  ): { valid: boolean; adjustedQty: number; message?: string } {
    const moq = product.minOrderQty || 1;
    const unitName = product.saleUnit || product.unit || 'kg';

    if (isNaN(quantity) || quantity <= 0) {
      return {
        valid: false,
        adjustedQty: moq,
        message: `Số lượng đặt tối thiểu (MOQ) cho sản phẩm này là ${moq} ${unitName}.`,
      };
    }

    if (quantity < moq) {
      return {
        valid: false,
        adjustedQty: moq,
        message: `Số lượng chưa đạt mức tối thiểu (MOQ: ${moq} ${unitName}). Hệ thống đã gợi ý số lượng hợp lệ.`,
      };
    }

    if (product.availableQty > 0 && quantity > product.availableQty && !product.preorderEnabled) {
      return {
        valid: false,
        adjustedQty: product.availableQty,
        message: `Số lượng yêu cầu (${quantity} ${unitName}) vượt quá tồn kho khả dụng (${product.availableQty} ${unitName}). Đã điều chỉnh về mức tối đa sẵn sàng giao.`,
      };
    }

    return { valid: true, adjustedQty: quantity };
  }

  refreshStock(productId: string): Observable<{ availableQty: number; updatedAt: string }> {
    return this.catalogApi.getProductDetail(productId).pipe(
      map((p) => ({
        availableQty: p.availableQty,
        updatedAt: new Date().toLocaleTimeString('vi-VN', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
      })),
      catchError(() =>
        of({
          availableQty: 0,
          updatedAt: new Date().toLocaleTimeString('vi-VN'),
        }),
      ),
    );
  }
}
