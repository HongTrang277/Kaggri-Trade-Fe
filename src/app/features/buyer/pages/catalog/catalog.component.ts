import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, of, switchMap } from 'rxjs';
import { CatalogApiService, CatalogFiltersResponse, CatalogQuery } from '../../../../core/services/catalog-api.service';
import { Product, ProductCategory } from '../../../../shared/models/product.model';
import { ProductCardComponent } from '../../components/product-card/product-card.component';
import { CartService } from '../../services/cart.service';
import { NumberDotPipe, PricePipe } from '../../../../shared/pipes/price.pipe';

@Component({
  selector: 'app-catalog',
  imports: [CommonModule, FormsModule, RouterModule, ProductCardComponent, PricePipe, NumberDotPipe],
  templateUrl: './catalog.component.html',
  styleUrl: './catalog.component.scss',
})
export class CatalogComponent {
  private readonly api = inject(CatalogApiService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly cart = inject(CartService);
  readonly categories = signal<ProductCategory[]>([]);
  readonly filters = signal<CatalogFiltersResponse>({
    vendors: [],
    provinces: [],
    certifications: [],
    commodities: [],
    varieties: [],
    grades: [],
    regions: [],
    provinceOptions: [],
  });
  readonly products = signal<Product[]>([]);
  readonly page = signal(1);
  readonly pages = signal(0);
  readonly total = signal(0);
  readonly loading = signal(true);
  readonly failed = signal(false);
  readonly filtersFailed = signal(false);
  readonly priceError = signal(false);
  readonly cards = signal(false);
  query: CatalogQuery = {};

  readonly filteredCommodities = computed(() => {
    const all = this.filters().commodities ?? [];
    const catId = this.query.categoryId;
    return catId ? all.filter((c) => c.categoryId === catId) : all;
  });

  readonly filteredVarieties = computed(() => {
    const all = this.filters().varieties ?? [];
    const cmdId = this.query.commodityId;
    return cmdId ? all.filter((v) => v.commodityId === cmdId) : [];
  });

  readonly activeFiltersCount = computed(() => {
    const q = this.query;
    let count = 0;
    if (q.search?.trim()) count++;
    if (q.categoryId) count++;
    if (q.commodityId) count++;
    if (q.varietyId) count++;
    if (q.gradeId) count++;
    if (q.regionCode) count++;
    if (q.vendorId) count++;
    if (q.province) count++;
    if (q.availability) count++;
    if (q.certification) count++;
    if (q.minPrice != null) count++;
    if (q.maxPrice != null) count++;
    return count;
  });

  constructor() {
    this.api.getCategories().subscribe({ next: (data) => this.categories.set(data), error: () => this.filtersFailed.set(true) });
    this.api.getFilters().subscribe({ next: (data) => this.filters.set(data), error: () => this.filtersFailed.set(true) });
    this.route.queryParams
      .pipe(
        switchMap((params) => {
          this.query = {
            search: params['q'],
            vendorId: params['vendor'],
            categoryId: params['category'],
            commodityId: params['commodity'],
            varietyId: params['variety'],
            gradeId: params['grade'],
            regionCode: params['region'],
            province: params['province'],
            availability: params['availability'],
            certification: params['certification'],
            sort: params['sort'] || 'newest',
            minPrice: params['min'] ? Number(params['min']) : undefined,
            maxPrice: params['max'] ? Number(params['max']) : undefined,
          };
          this.page.set(Math.max(1, parseInt(params['page'], 10) || 1));
          this.loading.set(true);
          this.failed.set(false);
          return this.api.getCatalog({ ...this.query, page: this.page(), limit: 12 }).pipe(catchError(() => of(null)));
        }),
        takeUntilDestroyed(),
      )
      .subscribe((result) => {
        this.loading.set(false);
        this.failed.set(!result);
        this.products.set(result?.items ?? []);
        this.total.set(result?.pagination?.total ?? 0);
        this.pages.set(result?.pagination?.pages ?? 0);
      });
  }

  selectCategoryChip(categoryId?: string): void {
    this.query.categoryId = categoryId;
    this.query.commodityId = undefined;
    this.query.varietyId = undefined;
    this.apply(1);
  }

  onCategoryFilterChange(): void {
    this.query.commodityId = undefined;
    this.query.varietyId = undefined;
    this.apply(1);
  }

  onCommodityFilterChange(): void {
    this.query.varietyId = undefined;
    this.apply(1);
  }

  clearFilters(): void {
    this.query = { sort: 'newest' };
    this.apply(1);
  }

  apply(page = 1): void {
    const q = this.query;
    if (q.minPrice != null && q.maxPrice != null && q.minPrice > q.maxPrice) {
      this.priceError.set(true);
      return;
    }
    this.priceError.set(false);
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        page,
        q: q.search?.trim() || null,
        vendor: q.vendorId || null,
        category: q.categoryId || null,
        commodity: q.commodityId || null,
        variety: q.varietyId || null,
        grade: q.gradeId || null,
        region: q.regionCode || null,
        province: q.province || null,
        availability: q.availability || null,
        certification: q.certification || null,
        min: q.minPrice ?? null,
        max: q.maxPrice ?? null,
        sort: q.sort || 'newest',
      },
    });
  }

  retry(): void {
    window.location.reload();
  }
}
