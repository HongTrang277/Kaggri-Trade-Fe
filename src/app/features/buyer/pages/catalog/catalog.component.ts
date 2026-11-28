import { Component, PLATFORM_ID, inject, signal, computed } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { BuyerDataService } from '../../services/buyer-data.service';
import { Product, VendorSummary } from '../../../../shared/models/product.model';
import { ProductCardComponent } from '../../components/product-card/product-card.component';
import { BuyerHeroBannerComponent } from '../../components/hero-banner/hero-banner.component';
import { BuyerCategoryShowcaseComponent } from '../../components/category-showcase/category-showcase.component';
import { BuyerStorySectionComponent } from '../../components/story-section/story-section.component';

@Component({
  selector: 'app-catalog',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    ProductCardComponent,
    BuyerHeroBannerComponent,
    BuyerCategoryShowcaseComponent,
    BuyerStorySectionComponent
  ],
  templateUrl: './catalog.component.html',
  styleUrl: './catalog.component.scss'
})
export class CatalogComponent {
  private readonly buyerData = inject(BuyerDataService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  products = signal<Product[]>([]);
  vendors = signal<VendorSummary[]>([]);
  categories = signal<string[]>(['Tất cả']);
  isLoading = signal(true);

  // Filters
  selectedCategory = signal<string>('all');
  selectedVendorId = signal<string>('all');
  selectedCert = signal<string>('all');
  sortBy = signal<'default' | 'price_asc' | 'price_desc' | 'stock_desc'>('default');
  searchKeyword = signal<string>('');

  certifications = ['Tất cả', 'VietGAP', 'GLOBALG.A.P.', 'Hữu cơ'];

  filteredProducts = computed(() => {
    let list = this.products();

    // Category filter
    if (this.selectedCategory() !== 'all' && this.selectedCategory() !== 'Tất cả') {
      const selectedCat = this.selectedCategory();
      list = list.filter(p => {
        const catName = typeof p.category === 'object' ? p.category.name : p.category;
        return catName === selectedCat;
      });
    }

    // Vendor filter
    if (this.selectedVendorId() !== 'all') {
      list = list.filter(p => p.vendorId === this.selectedVendorId() || p.vendor?.id === this.selectedVendorId());
    }

    // Certification filter
    if (this.selectedCert() !== 'all' && this.selectedCert() !== 'Tất cả') {
      const cert = this.selectedCert().toLowerCase();
      list = list.filter(p => p.vendor?.certification?.toLowerCase().includes(cert));
    }

    // Search query filter (strictly by product name, matching word start so "hoa" doesn't match "khoai")
    const kw = this.searchKeyword().toLowerCase().trim();
    if (kw) {
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const wordStartRegex = new RegExp(`(?:^|[\\s(\\[/,\\-])${escaped}`, 'i');
      list = list.filter(p => wordStartRegex.test(p.name));
    }

    // Sorting
    if (this.sortBy() === 'price_asc') {
      list = [...list].sort((a, b) => (a.unitPriceVnd || a.basePrice) - (b.unitPriceVnd || b.basePrice));
    } else if (this.sortBy() === 'price_desc') {
      list = [...list].sort((a, b) => (b.unitPriceVnd || b.basePrice) - (a.unitPriceVnd || a.basePrice));
    } else if (this.sortBy() === 'stock_desc') {
      list = [...list].sort((a, b) => a.availableQty - b.availableQty);
    }

    return list;
  });

  constructor() {
    this.loadMetaData();

    this.route.queryParams.subscribe(params => {
      const q = (params['q'] || '').trim();
      this.searchKeyword.set(q);
      if (params['vendor']) {
        this.selectedVendorId.set(params['vendor']);
      }
      this.loadProducts(q);
      if (q && this.isBrowser) {
        setTimeout(() => this.scrollToProducts(), 100);
      }
    });
  }

  private loadMetaData(): void {
    this.buyerData.getCategories().subscribe({
      next: (cats) => {
        const catNames = ['Tất cả', ...cats.map(c => c.name)];
        this.categories.set(catNames);
      },
      error: () => {}
    });

    this.buyerData.getVendors().subscribe(v => this.vendors.set(v));
  }

  private loadProducts(search?: string): void {
    this.isLoading.set(true);
    this.buyerData.getProducts({ limit: 100, ...(search ? { search } : {}) }).subscribe({
      next: (p) => {
        this.products.set(p);
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
      }
    });
  }

  resetFilters(): void {
    this.selectedCategory.set('all');
    this.selectedVendorId.set('all');
    this.selectedCert.set('all');
    this.searchKeyword.set('');
    this.sortBy.set('default');
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { q: null, vendor: null },
      queryParamsHandling: 'merge',
    });
  }

  scrollToProducts(): void {
    const el = document.getElementById('product-catalog-section');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  }

  onSelectCategory(categoryKey: string): void {
    this.selectedCategory.set(categoryKey);
    this.scrollToProducts();
  }

  scrollToStory(): void {
    const el = document.getElementById('story-section-anchor');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  }
}
