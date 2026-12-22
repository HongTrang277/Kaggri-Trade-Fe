import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Component, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { CatalogApiService } from '../../core/services/catalog-api.service';
import { Product, ProductCategory } from '../../shared/models/product.model';
import { NumberDotPipe, PricePipe } from '../../shared/pipes/price.pipe';

interface FilterFacets {
  vendors: Array<{ id: string; name: string }>;
  provinces: string[];
  certifications: string[];
}

@Component({
  selector: 'app-landing',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, PricePipe, NumberDotPipe],
  templateUrl: './landing.component.html',
  styleUrl: './landing.component.scss'
})
export class LandingComponent {
  private readonly catalogApi = inject(CatalogApiService);
  private readonly router = inject(Router);
  private readonly platformId = inject(PLATFORM_ID);
  readonly auth = inject(AuthService);

  readonly mobileMenuOpen = signal(false);
  readonly searchKeyword = signal('');
  readonly activePriceCategoryId = signal<string | null>(null);

  readonly loading = signal(true);
  readonly productsLoading = signal(false);
  readonly loadError = signal(false);

  readonly categories = signal<ProductCategory[]>([]);
  readonly featuredProducts = signal<Product[]>([]);
  readonly totalProducts = signal(0);
  readonly facets = signal<FilterFacets>({
    vendors: [],
    provinces: [],
    certifications: []
  });

  readonly featuredVendors = computed(() => this.facets().vendors.slice(0, 8));

  readonly dashboardRoute = computed(() => {
    const role = this.auth.currentRole();
    if (!role) return '/auth/login';
    return this.auth.getRedirectUrlForRole(role);
  });

  readonly paymentModes = [
    {
      code: 'TRẢ TRƯỚC 100%',
      title: 'Thanh toán toàn bộ khi đặt hàng',
      desc: 'Phù hợp cho đơn hàng thu mua nhanh, đơn đặt thử hoặc doanh nghiệp mới chưa thiết lập hạn mức tín dụng.',
      highlight: 'Xác nhận ngay khi thanh toán'
    },
    {
      code: 'ĐẶT CỌC NGHIỆM THU',
      title: 'Đặt cọc trước, thanh toán phần còn lại khi nhận',
      desc: 'Đặt cọc theo tỷ lệ tối thiểu của nhà cung cấp khi tạo đơn và thanh toán nốt phần còn lại ngay sau khi nghiệm thu hàng.',
      highlight: 'Giảm rủi ro chất lượng lô hàng'
    },
    {
      code: 'MUA CHỊU MỘT PHẦN',
      title: 'Trả trước một phần, ghi nhận công nợ theo kỳ hạn',
      desc: 'Áp dụng cho doanh nghiệp có hạn mức được phê duyệt: thanh toán phần trả trước cộng phí giao, phần còn lại ghi nhận công nợ.',
      highlight: 'Tối ưu dòng tiền thu mua định kỳ'
    },
    {
      code: 'MUA CHỊU TOÀN BỘ',
      title: 'Ghi nhận công nợ toàn bộ tiền hàng trong hạn mức',
      desc: 'Dành cho đối tác doanh nghiệp đủ điều kiện tín dụng tại nhà cung cấp, đối chiếu sao kê và tất toán theo kỳ hạn thỏa thuận.',
      highlight: 'Quản lý tập trung qua sổ công nợ'
    }
  ];

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      this.loadMarketData();
    }
  }

  loadMarketData(): void {
    this.loading.set(true);
    this.loadError.set(false);

    forkJoin({
      categories: this.catalogApi.getCategories().pipe(catchError(() => of(null))),
      filters: this.catalogApi.getFilters().pipe(catchError(() => of(null))),
      catalog: this.catalogApi.getCatalog({ page: 1, limit: 8, sort: 'newest', availability: 'IN_STOCK' }).pipe(catchError(() => of(null)))
    }).subscribe(({ categories, filters, catalog }) => {
      if (!categories && !filters && !catalog) {
        this.loadError.set(true);
        this.loading.set(false);
        return;
      }
      if (categories) this.categories.set(categories);
      if (filters) this.facets.set(filters);
      if (catalog) {
        this.featuredProducts.set(catalog.items);
        this.totalProducts.set(catalog.pagination?.total ?? catalog.total ?? catalog.items.length);
      }
      this.loading.set(false);
    });
  }

  onHeroSearch(): void {
    const q = this.searchKeyword().trim();
    this.router.navigate(['/buyer/catalog'], q ? { queryParams: { q } } : {});
  }

  selectPriceCategory(catId: string | null): void {
    if (this.activePriceCategoryId() === catId) return;
    this.activePriceCategoryId.set(catId);
    this.productsLoading.set(true);
    this.catalogApi
      .getCatalog({
        page: 1,
        limit: 8,
        sort: 'newest',
        categoryId: catId || undefined
      })
      .pipe(catchError(() => of(null)))
      .subscribe(result => {
        if (result) {
          this.featuredProducts.set(result.items);
        }
        this.productsLoading.set(false);
      });
  }

  availabilityLabel(p: Product): string {
    if (p.availableQty >= p.minOrderQty) return 'Sẵn hàng';
    if (p.preorderEnabled) return 'Đặt trước';
    return 'Hết hàng';
  }

  availabilityBadgeClass(p: Product): string {
    if (p.availableQty >= p.minOrderQty) return 'kt-badge-success';
    if (p.preorderEnabled) return 'kt-badge-info';
    return 'kt-badge-neutral';
  }

  vendorInitials(name: string): string {
    const words = name.trim().split(/\s+/).filter(Boolean);
    if (words.length >= 2) {
      return (words[0][0] + words[words.length - 1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  }
}
