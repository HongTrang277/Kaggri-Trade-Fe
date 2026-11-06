import { Component, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterModule, Router } from '@angular/router';
import { BuyerDataService } from '../../services/buyer-data.service';
import { Product, VendorSummary, ProductCategory } from '../../../../shared/models/product.model';
import { ProductCardComponent } from '../../components/product-card/product-card.component';
import { BuyerCategoryShowcaseComponent } from '../../components/category-showcase/category-showcase.component';

@Component({
  selector: 'app-catalog',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    ProductCardComponent,
    BuyerCategoryShowcaseComponent,
  ],
  templateUrl: './catalog.component.html',
  styleUrl: './catalog.component.scss',
})
export class CatalogComponent {
  private readonly buyerData = inject(BuyerDataService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  products = signal<Product[]>([]);
  vendors = signal<VendorSummary[]>([]);
  categories = signal<string[]>(['Tất cả']);
  isLoading = signal(true);
  categoryItems = signal<ProductCategory[]>([]);
  loadError = signal(false);
  filtersOpen = signal(false);
  activeFilterCount = computed(
    () => Number(this.selectedVendorId() !== 'all') + Number(this.availability() !== 'all'),
  );
  page = signal(1);
  readonly pageSize = 12;
  availability = signal('all');
  readonly pageCount = computed(() =>
    Math.max(1, Math.ceil(this.filteredProducts().length / this.pageSize)),
  );
  readonly visibleProducts = computed(() =>
    this.filteredProducts().slice((this.page() - 1) * this.pageSize, this.page() * this.pageSize),
  );

  // Filters
  selectedCategory = signal<string>('all');
  selectedVendorId = signal<string>('all');
  sortBy = signal<'default' | 'price_asc' | 'price_desc' | 'stock_desc'>('default');
  searchKeyword = signal<string>('');

  filteredProducts = computed(() => {
    let list = this.products();
    if (this.availability() !== 'all')
      list = list.filter((p) => p.inventory?.availability === this.availability());

    // Category filter
    if (this.selectedCategory() !== 'all' && this.selectedCategory() !== 'Tất cả') {
      const selectedCat = this.selectedCategory();
      list = list.filter((p) => {
        const catName = typeof p.category === 'object' ? p.category.name : p.category;
        return catName === selectedCat;
      });
    }

    // Vendor filter
    if (this.selectedVendorId() !== 'all') {
      list = list.filter(
        (p) => p.vendorId === this.selectedVendorId() || p.vendor?.id === this.selectedVendorId(),
      );
    }

    // Search query filter
    const kw = this.searchKeyword().toLowerCase().trim();
    if (kw) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(kw) ||
          p.sku.toLowerCase().includes(kw) ||
          p.vendor?.name?.toLowerCase().includes(kw) ||
          p.origin?.toLowerCase().includes(kw),
      );
    }

    // Sorting
    if (this.sortBy() === 'price_asc') {
      list = [...list].sort(
        (a, b) => (a.unitPriceVnd || a.basePrice) - (b.unitPriceVnd || b.basePrice),
      );
    } else if (this.sortBy() === 'price_desc') {
      list = [...list].sort(
        (a, b) => (b.unitPriceVnd || b.basePrice) - (a.unitPriceVnd || a.basePrice),
      );
    } else if (this.sortBy() === 'stock_desc') {
      list = [...list].sort((a, b) => a.availableQty - b.availableQty);
    }

    if (this.sortBy() === 'default') {
      const provinces = [...new Set(list.map((p) => p.originProvince || ''))].sort();
      const groups = this.categoryItems().map((c, categoryIndex) =>
        list
          .filter((p) => p.category === c.name)
          .sort((a, b) => {
            const rank = (p: Product) =>
              (provinces.indexOf(p.originProvince || '') -
                (categoryIndex % provinces.length) +
                provinces.length) %
              provinces.length;
            return rank(a) - rank(b);
          }),
      );
      const known = new Set(groups.flat().map((p) => p.id));
      groups.push(list.filter((p) => !known.has(p.id)));
      list = [];
      for (let index = 0; groups.some((g) => index < g.length); index++) {
        for (const group of groups) if (group[index]) list.push(group[index]);
      }
    }
    return list;
  });

  constructor() {
    this.route.queryParams.subscribe((params) => {
      this.searchKeyword.set(params['q'] || '');
      this.page.set(1);
      this.selectedVendorId.set(params['vendor'] || 'all');
    });

    this.loadData();
  }

  retryLoad(): void {
    this.loadError.set(false);
    this.loadData();
  }

  clearSearch(): void {
    this.searchKeyword.set('');
    this.page.set(1);
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { q: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  private loadData(): void {
    this.isLoading.set(true);

    this.buyerData.getCategories().subscribe({
      next: (cats) => {
        const catNames = ['Tất cả', ...cats.map((c) => c.name)];
        this.categories.set(catNames);
        this.categoryItems.set(cats);
      },
      error: () => {},
    });

    this.buyerData.getPublicProducts().subscribe({
      next: (p) => {
        this.products.set(p);
        this.vendors.set([
          ...new Map(
            p.filter((item) => item.vendor?.id).map((item) => [item.vendor!.id, item.vendor!]),
          ).values(),
        ]);
        this.isLoading.set(false);
      },
      error: () => {
        this.loadError.set(true);
        this.isLoading.set(false);
      },
    });
  }

  resetFilters(): void {
    if (
      this.route.snapshot.queryParamMap.has('q') ||
      this.route.snapshot.queryParamMap.has('vendor')
    )
      this.router.navigate([], { relativeTo: this.route, queryParams: {}, replaceUrl: true });
    this.selectedCategory.set('all');
    this.selectedVendorId.set('all');
    this.searchKeyword.set('');
    this.sortBy.set('default');
    this.availability.set('all');
    this.page.set(1);
  }

  scrollToProducts(): void {
    const el = document.getElementById('product-catalog-section');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  }

  onSelectCategory(categoryKey: string): void {
    this.selectedCategory.set(categoryKey);
    this.page.set(1);
    this.scrollToProducts();
  }

  scrollToStory(): void {
    const el = document.getElementById('story-section-anchor');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  }
}
