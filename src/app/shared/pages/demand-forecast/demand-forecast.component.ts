import { Component, OnDestroy, OnInit, computed, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { Subscription } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import {
  AdminDemandRunSummary,
  AdminRunMetricsResponse,
  DemandForecastApiService,
  DemandForecastRow,
  DemandForecastStatus,
  DemandItemFilterOption,
  DemandRunMeta,
  ForecastLevel,
  MarketDemandDetailResponse,
  MarketDemandFiltersResponse,
  MetricBlock,
  VendorDemandDetailResponse,
  VendorDemandFiltersResponse,
} from '../../../core/services/demand-forecast-api.service';
import { DemandForecastChartComponent } from '../../components/demand-forecast-chart/demand-forecast-chart.component';

type RoleMode = 'vendor' | 'buyer' | 'admin';
type ActiveTab = 'mine' | 'market' | 'overview' | 'diagnostic';

@Component({
  selector: 'app-demand-forecast-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, DemandForecastChartComponent],
  templateUrl: './demand-forecast.component.html',
  styleUrl: './demand-forecast.component.scss',
})
export class DemandForecastPageComponent implements OnInit, OnDestroy {
  private readonly api = inject(DemandForecastApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly auth = inject(AuthService);

  readonly roleMode = signal<RoleMode>('buyer');
  readonly activeTab = signal<ActiveTab>('market');

  // Shared filter state (preserved across valid tab switches)
  readonly categorySlug = signal<string>('');
  readonly commodityCode = signal<string>('');
  readonly catalogItemCode = signal<string>('');
  readonly regionCode = signal<string>('ALL');
  readonly horizonH = signal<number>(1);
  readonly statusFilter = signal<string>('');
  readonly searchQuery = signal<string>('');
  readonly marketLevel = signal<ForecastLevel>('ITEM');
  readonly myItemsOnly = signal<boolean>(false);
  readonly sourceMode = signal<'PBL6_EXPERIMENT' | 'DEMO_ONLY'>('PBL6_EXPERIMENT');
  readonly page = signal<number>(1);
  readonly limit = 15;

  // Filter metadata
  readonly vendorFilters = signal<VendorDemandFiltersResponse | null>(null);
  readonly marketFilters = signal<MarketDemandFiltersResponse | null>(null);

  // List state
  readonly listLoading = signal<boolean>(false);
  readonly listError = signal<string | null>(null);
  readonly runMeta = signal<DemandRunMeta | null>(null);
  readonly rows = signal<DemandForecastRow[]>([]);
  readonly totalRows = signal<number>(0);
  readonly totalPages = signal<number>(0);
  readonly emptyMessage = signal<string | null>(null);
  // The status column only appears when a row on this page has something to warn about.
  readonly showStatusColumn = computed(() =>
    this.rows().some((r) => r.status !== 'OK' || r.inventoryCheck?.status === 'LOW_STOCK_WARNING'),
  );

  // Selected item detail state
  readonly selectedItemCode = signal<string | null>(null);
  readonly detailLoading = signal<boolean>(false);
  readonly detailError = signal<string | null>(null);
  readonly vendorDetail = signal<VendorDemandDetailResponse | null>(null);
  readonly marketDetail = signal<MarketDemandDetailResponse | null>(null);

  // Admin overview & diagnostic state
  readonly adminRunsLoading = signal<boolean>(false);
  readonly adminRunsError = signal<string | null>(null);
  readonly adminRuns = signal<AdminDemandRunSummary[]>([]);
  readonly selectedRunId = signal<string>('');
  readonly adminMetricsLoading = signal<boolean>(false);
  readonly adminMetrics = signal<AdminRunMetricsResponse | null>(null);
  readonly diagnosticVendorId = signal<string>('');
  readonly diagnosticItemCode = signal<string>('');
  readonly diagnosticRegionCode = signal<string>('ALL');
  readonly diagnosticLoading = signal<boolean>(false);
  readonly diagnosticError = signal<string | null>(null);
  readonly diagnosticDetail = signal<VendorDemandDetailResponse | null>(null);

  // Request cancellation tokens to drop stale responses on fast tab/filter switches
  private listSub: Subscription | null = null;
  private detailSub: Subscription | null = null;
  private filterSub: Subscription | null = null;
  private adminSub: Subscription | null = null;
  private lastUserId: string | null = null;

  // Derived filter options
  readonly activeCategories = computed(() => {
    if (this.activeTab() === 'mine') {
      return this.vendorFilters()?.categories ?? [];
    }
    return this.marketFilters()?.categories ?? [];
  });

  readonly activeCommodities = computed(() => {
    const all =
      this.activeTab() === 'mine'
        ? (this.vendorFilters()?.commodities ?? [])
        : (this.marketFilters()?.commodities ?? []);
    const cat = this.categorySlug();
    return cat ? all.filter((c) => c.categorySlug === cat) : all;
  });

  readonly activeItems = computed<DemandItemFilterOption[]>(() => {
    const all =
      this.activeTab() === 'mine'
        ? (this.vendorFilters()?.items ?? [])
        : (this.marketFilters()?.items ?? []);
    const cat = this.categorySlug();
    const cmd = this.commodityCode();
    return all.filter((i) => {
      if (cat && i.categorySlug !== cat) return false;
      if (cmd && i.commodityCode !== cmd) return false;
      return true;
    });
  });

  readonly regions = [
    { code: 'ALL', name: 'Tất cả vùng' },
    { code: 'NORTH', name: 'Miền Bắc' },
    { code: 'CENTRAL', name: 'Miền Trung – Tây Nguyên' },
    { code: 'SOUTH', name: 'Miền Nam' },
  ];

  readonly horizonOptions = [
    { h: 1, label: 'Tuần T+1 (Tuần tới)' },
    { h: 2, label: 'Tuần T+2' },
    { h: 3, label: 'Tuần T+3' },
    { h: 4, label: 'Tuần T+4' },
  ];

  readonly statusOptions = computed(() => {
    const base = [
      { value: '', label: 'Mọi trạng thái' },
      { value: 'OK', label: 'Đủ lịch sử (OK)' },
      { value: 'LOW_HISTORY', label: 'Lịch sử ngắn (4–12 tuần)' },
      { value: 'INSUFFICIENT_HISTORY', label: 'Chưa đủ lịch sử (<4 tuần)' },
      { value: 'UNSUPPORTED_UNIT', label: 'Đơn vị ngoài kg' },
      { value: 'NO_DATA', label: 'Chưa có dự báo' },
    ];
    if (this.activeTab() === 'market') {
      base.splice(4, 0, { value: 'RESTRICTED', label: 'Hạn chế công bố (<3 NCC)' });
    }
    return base;
  });

  readonly overallMetricRows = computed(() => {
    const summary = this.adminMetrics()?.metricsSummary;
    if (!summary) return [];
    const out: Array<{ scope: 'VENDOR' | 'MARKET'; model: string; metrics: MetricBlock; vendorMeanMae?: number | null }> = [];
    for (const scope of ['VENDOR', 'MARKET'] as const) {
      const models = summary[scope];
      if (!models) continue;
      for (const model of ['Selected', 'LightGBM_Quantile', 'MA4', 'SeasonalNaive', 'ResidualMedian13']) {
        const block = models[model]?.overallItemRegion;
        if (block) {
          out.push({
            scope,
            model,
            metrics: block,
            vendorMeanMae: models[model]?.equalWeightVendorMeanMAE ?? null,
          });
        }
      }
    }
    return out;
  });

  readonly byHorizonMetricRows = computed(() => {
    const summary = this.adminMetrics()?.metricsSummary;
    if (!summary) return [];
    const out: Array<{ scope: string; h: string; metrics: MetricBlock }> = [];
    for (const scope of ['VENDOR', 'MARKET'] as const) {
      const group = (summary[scope]?.['Selected'] ?? summary[scope]?.['LightGBM_Quantile'])?.byHorizon;
      if (!group) continue;
      for (const h of ['1', '2', '3', '4']) {
        if (group[h]) out.push({ scope, h: `T+${h}`, metrics: group[h] });
      }
    }
    return out;
  });

  constructor() {
    // CRITICAL SECURITY ISOLATION: Wipe all private vendor state immediately whenever user account switches or logs out!
    effect(() => {
      const uid = this.auth.currentUser()?.id ?? null;
      if (this.lastUserId !== null && this.lastUserId !== uid) {
        this.clearPrivateVendorState();
        if (uid) {
          this.reloadCurrentTab();
        }
      }
      this.lastUserId = uid;
    });
  }

  ngOnInit(): void {
    const mode = (this.route.snapshot.data['roleMode'] as RoleMode) || 'buyer';
    this.roleMode.set(mode);

    const qp = this.route.snapshot.queryParamMap;
    const requestedTab = qp.get('tab');
    if (mode === 'vendor') {
      this.activeTab.set(requestedTab === 'market' ? 'market' : 'mine');
    } else if (mode === 'admin') {
      if (requestedTab === 'market' || requestedTab === 'diagnostic') {
        this.activeTab.set(requestedTab);
      } else {
        this.activeTab.set('overview');
      }
    } else {
      this.activeTab.set('market');
    }

    if (qp.get('region')) this.regionCode.set(qp.get('region')!);
    if (qp.get('h')) {
      const parsedH = Number(qp.get('h'));
      if (parsedH >= 1 && parsedH <= 4) this.horizonH.set(parsedH);
    }
    if (qp.get('category')) this.categorySlug.set(qp.get('category')!);
    if (qp.get('commodity')) this.commodityCode.set(qp.get('commodity')!);
    if (qp.get('item')) {
      const code = qp.get('item')!;
      this.catalogItemCode.set(code);
      this.selectedItemCode.set(code);
    }
    if (qp.get('q')) this.searchQuery.set(qp.get('q')!);
    if (this.activeTab() === 'market' && qp.get('sourceMode') === 'DEMO_ONLY') {
      this.sourceMode.set('DEMO_ONLY');
    }
    if (qp.get('myItemsOnly') === 'true' && mode === 'vendor') {
      this.myItemsOnly.set(true);
    }

    this.loadFiltersAndData(!!qp.get('item'));
  }

  ngOnDestroy(): void {
    this.cancelInFlightRequests();
  }

  private cancelInFlightRequests(): void {
    this.listSub?.unsubscribe();
    this.detailSub?.unsubscribe();
    this.filterSub?.unsubscribe();
    this.adminSub?.unsubscribe();
  }

  private clearPrivateVendorState(): void {
    this.cancelInFlightRequests();
    this.vendorFilters.set(null);
    this.vendorDetail.set(null);
    this.diagnosticDetail.set(null);
    this.rows.set([]);
    this.selectedItemCode.set(null);
  }

  switchTab(tab: ActiveTab): void {
    if (this.activeTab() === tab) return;
    this.cancelInFlightRequests();
    this.activeTab.set(tab);
    this.page.set(1);
    this.detailError.set(null);
    this.listError.set(null);
    this.vendorDetail.set(null);
    this.marketDetail.set(null);
    this.selectedItemCode.set(null);
    this.catalogItemCode.set('');

    if (tab === 'mine') {
      this.sourceMode.set('PBL6_EXPERIMENT');
      this.myItemsOnly.set(false);
      this.marketLevel.set('ITEM');
      if (this.statusFilter() === 'RESTRICTED') this.statusFilter.set('');
    }
    this.syncQueryParams();
    this.loadFiltersAndData(false);
  }

  private syncQueryParams(): void {
    const queryParams: Record<string, string | number | null> = {
      tab: this.roleMode() === 'buyer' ? null : this.activeTab(),
      region: this.regionCode() !== 'ALL' ? this.regionCode() : null,
      h: this.horizonH() !== 1 ? this.horizonH() : null,
      category: this.categorySlug() || null,
      commodity: this.commodityCode() || null,
      item: this.selectedItemCode() || null,
      q: this.searchQuery().trim() || null,
      sourceMode: this.activeTab() === 'market' && this.sourceMode() === 'DEMO_ONLY' ? 'DEMO_ONLY' : null,
      myItemsOnly: this.activeTab() === 'market' && this.myItemsOnly() ? 'true' : null,
    };
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      replaceUrl: true,
    });
  }

  private loadFiltersAndData(autoOpenSelectedItem: boolean): void {
    const tab = this.activeTab();
    if (tab === 'overview') {
      this.loadAdminRuns();
      return;
    }
    if (tab === 'diagnostic') {
      if (this.adminRuns().length === 0) {
        this.loadAdminRuns(true);
      } else if (!this.marketFilters()) {
        this.filterSub = this.api.getMarketFilters().subscribe({ next: (f) => this.marketFilters.set(f) });
      }
      return;
    }

    if (tab === 'mine') {
      this.filterSub = this.api.getVendorFilters().subscribe({
        next: (f) => {
          this.vendorFilters.set(f);
          if (f.run) this.runMeta.set(f.run);
        },
        error: () => {
          // Handled by main list fetch
        },
      });
    } else {
      this.filterSub = this.api.getMarketFilters().subscribe({
        next: (f) => {
          this.marketFilters.set(f);
          if (f.run) this.runMeta.set(f.run);
        },
        error: () => {
          // Handled by main list fetch
        },
      });
    }

    this.loadList(autoOpenSelectedItem);
  }

  reloadCurrentTab(): void {
    this.loadFiltersAndData(!!this.selectedItemCode());
  }

  onCategoryChange(val: string): void {
    this.categorySlug.set(val);
    this.commodityCode.set('');
    this.catalogItemCode.set('');
    this.page.set(1);
    this.syncQueryParams();
    this.loadList(false);
  }

  onCommodityChange(val: string): void {
    this.commodityCode.set(val);
    this.catalogItemCode.set('');
    this.page.set(1);
    this.syncQueryParams();
    this.loadList(false);
  }

  onItemFilterChange(val: string): void {
    this.catalogItemCode.set(val);
    this.page.set(1);
    if (val) {
      this.selectedItemCode.set(val);
    }
    this.syncQueryParams();
    this.loadList(!!val);
  }

  onRegionChange(val: string): void {
    this.regionCode.set(val);
    this.page.set(1);
    this.syncQueryParams();
    this.loadList(!!this.selectedItemCode());
  }

  onHorizonChange(val: number): void {
    this.horizonH.set(Number(val));
    this.page.set(1);
    this.syncQueryParams();
    this.loadList(false);
  }

  onStatusChange(val: string): void {
    this.statusFilter.set(val);
    this.page.set(1);
    this.loadList(false);
  }

  onMyItemsOnlyChange(checked: boolean): void {
    this.myItemsOnly.set(checked);
    this.page.set(1);
    this.syncQueryParams();
    this.loadList(false);
  }

  onSourceModeChange(mode: 'PBL6_EXPERIMENT' | 'DEMO_ONLY'): void {
    this.detailSub?.unsubscribe();
    this.marketDetail.set(null);
    this.rows.set([]);
    this.statusFilter.set('');
    this.sourceMode.set(mode);
    this.page.set(1);
    this.syncQueryParams();
    this.loadList(!!this.selectedItemCode());
  }

  onSearchSubmit(): void {
    this.page.set(1);
    this.syncQueryParams();
    this.loadList(false);
  }

  resetFilters(): void {
    this.categorySlug.set('');
    this.commodityCode.set('');
    this.catalogItemCode.set('');
    this.regionCode.set('ALL');
    this.horizonH.set(1);
    this.statusFilter.set('');
    this.searchQuery.set('');
    this.myItemsOnly.set(false);
    this.marketLevel.set('ITEM');
    this.page.set(1);
    this.syncQueryParams();
    this.loadList(false);
  }

  goToPage(nextPage: number): void {
    if (nextPage < 1 || nextPage > this.totalPages()) return;
    this.page.set(nextPage);
    this.loadList(false);
  }

  loadList(openDetailAfterLoad: boolean): void {
    this.listSub?.unsubscribe();
    this.listLoading.set(true);
    this.listError.set(null);
    this.emptyMessage.set(null);

    const tab = this.activeTab();
    if (tab === 'mine') {
      this.listSub = this.api
        .getVendorDemand({
          categorySlug: this.categorySlug() || undefined,
          commodityCode: this.commodityCode() || undefined,
          catalogItemCode: this.catalogItemCode() || undefined,
          regionCode: this.regionCode(),
          horizonH: this.horizonH(),
          status: this.statusFilter() || undefined,
          search: this.searchQuery().trim() || undefined,
          page: this.page(),
          limit: this.limit,
        })
        .subscribe({
          next: (res) => {
            this.runMeta.set(res.run);
            this.rows.set(res.items);
            this.totalRows.set(res.pagination.total);
            this.totalPages.set(res.pagination.totalPages);
            this.emptyMessage.set(res.emptyMessage ?? null);
            this.listLoading.set(false);

            const targetCode = this.selectedItemCode() || res.items[0]?.catalogItemCode || null;
            if (targetCode && (openDetailAfterLoad || !this.vendorDetail())) {
              this.selectItem(targetCode, false);
            }
          },
          error: (err) => {
            this.listError.set(err?.error?.error?.message || 'Không thể tải dữ liệu dự báo cửa hàng. Vui lòng thử lại.');
            this.listLoading.set(false);
          },
        });
      return;
    }

    this.listSub = this.api
      .getMarketDemand({
        level: this.marketLevel(),
        categorySlug: this.categorySlug() || undefined,
        commodityCode: this.commodityCode() || undefined,
        catalogItemCode: this.catalogItemCode() || undefined,
        regionCode: this.regionCode(),
        horizonH: this.horizonH(),
        status: this.statusFilter() || undefined,
        myItemsOnly: this.roleMode() === 'vendor' && this.myItemsOnly() ? true : undefined,
        sourceMode: this.sourceMode(),
        search: this.searchQuery().trim() || undefined,
        page: this.page(),
        limit: this.limit,
      })
      .subscribe({
        next: (res) => {
          this.runMeta.set(res.run);
          this.rows.set(res.items);
          this.totalRows.set(res.pagination.total);
          this.totalPages.set(res.pagination.totalPages);
          this.emptyMessage.set(res.emptyMessage ?? null);
          this.listLoading.set(false);

          const targetCode =
            this.selectedItemCode() ||
            (this.marketLevel() === 'ITEM' ? res.items[0]?.catalogItemCode ?? null : null);
          if (targetCode && this.marketLevel() === 'ITEM' && (openDetailAfterLoad || !this.marketDetail())) {
            this.selectItem(targetCode, false);
          }
        },
        error: (err) => {
          this.listError.set(err?.error?.error?.message || 'Không thể tải dữ liệu dự báo thị trường. Vui lòng thử lại.');
          this.listLoading.set(false);
        },
      });
  }

  selectItem(catalogItemCode: string | null, syncUrl = true): void {
    if (!catalogItemCode) return;
    this.selectedItemCode.set(catalogItemCode);
    if (syncUrl) this.syncQueryParams();

    this.detailSub?.unsubscribe();
    this.detailLoading.set(true);
    this.detailError.set(null);

    if (this.activeTab() === 'mine') {
      this.marketDetail.set(null);
      this.detailSub = this.api
        .getVendorItemDetail(catalogItemCode, {
          regionCode: this.regionCode(),
          sourceMode: this.sourceMode(),
        })
        .subscribe({
          next: (detail) => {
            this.vendorDetail.set(detail);
            this.detailLoading.set(false);
          },
          error: (err) => {
            this.detailError.set(
              err?.error?.error?.message || 'Không tải được chi tiết dự báo của mặt hàng trong cửa hàng.',
            );
            this.detailLoading.set(false);
          },
        });
    } else {
      this.vendorDetail.set(null);
      this.detailSub = this.api
        .getMarketItemDetail(catalogItemCode, {
          regionCode: this.regionCode(),
          sourceMode: this.sourceMode(),
        })
        .subscribe({
          next: (detail) => {
            this.marketDetail.set(detail);
            this.detailLoading.set(false);
          },
          error: (err) => {
            this.detailError.set(
              err?.error?.error?.message || 'Không tải được chi tiết dự báo thị trường cho mặt hàng này.',
            );
            this.detailLoading.set(false);
          },
        });
    }
  }

  switchDetailRegion(nextRegion: string): void {
    this.regionCode.set(nextRegion);
    this.syncQueryParams();
    this.loadList(true);
  }

  // =========================================================================
  // ADMIN OVERVIEW & DIAGNOSTIC
  // =========================================================================

  loadAdminRuns(alsoLoadMarketFilters = false): void {
    this.adminSub?.unsubscribe();
    this.adminRunsLoading.set(true);
    this.adminRunsError.set(null);

    if (alsoLoadMarketFilters && !this.marketFilters()) {
      this.filterSub = this.api.getMarketFilters().subscribe({ next: (f) => this.marketFilters.set(f) });
    }

    this.adminSub = this.api.getAdminRuns().subscribe({
      next: (res) => {
        this.adminRuns.set(res.runs);
        this.adminRunsLoading.set(false);
        const latestPublished = res.runs.find((r) => r.status === 'PUBLISHED') ?? res.runs[0];
        if (latestPublished) {
          this.selectedRunId.set(latestPublished.id);
          this.loadAdminRunMetrics(latestPublished.id);
        }
      },
      error: (err) => {
        this.adminRunsError.set(err?.error?.error?.message || 'Không tải được danh sách phiên dự báo.');
        this.adminRunsLoading.set(false);
      },
    });
  }

  loadAdminRunMetrics(runId: string): void {
    if (!runId) return;
    this.selectedRunId.set(runId);
    this.adminMetricsLoading.set(true);
    this.api.getAdminRunMetrics(runId).subscribe({
      next: (res) => {
        this.adminMetrics.set(res);
        this.runMeta.set(res.run);
        if (!this.diagnosticVendorId() && res.vendors.length > 0) {
          this.diagnosticVendorId.set(res.vendors[0]!.id);
        }
        this.adminMetricsLoading.set(false);
      },
      error: (err) => {
        this.adminRunsError.set(err?.error?.error?.message || 'Không tải được chỉ số đánh giá mô hình.');
        this.adminMetricsLoading.set(false);
      },
    });
  }

  runAdminVendorDiagnostic(): void {
    const vid = this.diagnosticVendorId();
    const item = this.diagnosticItemCode().trim();
    if (!vid || !item) {
      this.diagnosticError.set('Vui lòng chọn nhà cung cấp và nhập hoặc chọn mã mặt hàng.');
      return;
    }
    this.diagnosticLoading.set(true);
    this.diagnosticError.set(null);
    this.api
      .getAdminVendorItemDetail(vid, item, { regionCode: this.diagnosticRegionCode() })
      .subscribe({
        next: (detail) => {
          this.diagnosticDetail.set(detail);
          this.diagnosticLoading.set(false);
        },
        error: (err) => {
          this.diagnosticDetail.set(null);
          this.diagnosticError.set(
            err?.error?.error?.message || 'Nhà cung cấp này không bán mặt hàng đã chọn hoặc chưa có dự báo.',
          );
          this.diagnosticLoading.set(false);
        },
      });
  }

  // =========================================================================
  // FORMATTING & LABELS
  // =========================================================================

  formatKg(val: number | null | undefined): string {
    if (val === null || val === undefined || Number.isNaN(val)) return '—';
    return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(val)} kg`;
  }

  formatPct(val: number | null | undefined, digits = 1): string {
    if (val === null || val === undefined || Number.isNaN(val)) return 'N/A';
    return `${(val * 100).toFixed(digits)}%`;
  }

  formatTrendPct(val: number | null | undefined): string {
    if (val === null || val === undefined || Number.isNaN(val)) return 'N/A';
    const sign = val > 0 ? '+' : '';
    return `${sign}${val.toFixed(1)}%`;
  }

  formatDateVi(isoDate: string | null | undefined): string {
    if (!isoDate) return '—';
    const d = isoDate.slice(0, 10).split('-');
    if (d.length !== 3) return isoDate;
    return `${d[2]}/${d[1]}/${d[0]}`;
  }

  statusLabel(status: DemandForecastStatus): string {
    switch (status) {
      case 'OK':
        return 'Đủ lịch sử';
      case 'LOW_HISTORY':
        return 'Lịch sử ngắn';
      case 'INSUFFICIENT_HISTORY':
        return 'Thiếu lịch sử';
      case 'RESTRICTED':
        return 'Hạn chế (<3 NCC)';
      case 'UNSUPPORTED_UNIT':
        return 'Ngoài đơn vị kg';
      case 'NO_DATA':
      default:
        return 'Chưa có dữ liệu';
    }
  }

  statusBadgeClass(status: DemandForecastStatus): string {
    switch (status) {
      case 'OK':
        return 'bg-emerald-50 text-emerald-800 border-emerald-200';
      case 'LOW_HISTORY':
        return 'bg-sky-50 text-sky-800 border-sky-200';
      case 'INSUFFICIENT_HISTORY':
        return 'bg-stone-100 text-stone-700 border-stone-200';
      case 'RESTRICTED':
        return 'bg-amber-50 text-amber-900 border-amber-200';
      case 'UNSUPPORTED_UNIT':
        return 'bg-purple-50 text-purple-800 border-purple-200';
      case 'NO_DATA':
      default:
        return 'bg-rose-50 text-rose-800 border-rose-200';
    }
  }

  formatInt(val: number | null | undefined): string {
    if (val === null || val === undefined || Number.isNaN(val)) return '—';
    return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(val);
  }

  formatNum(val: number | null | undefined, digits = 1): string {
    if (val === null || val === undefined || Number.isNaN(val)) return 'N/A';
    return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(val);
  }

  modelLabel(code: string): string {
    switch (code) {
      case 'Selected':
        return 'Phương pháp được chọn';
      case 'ResidualMedian13':
        return 'Trung vị nhu cầu chưa đặt trước (13 tuần)';
      case 'LightGBM_Quantile':
      case 'LIGHTGBM_QUANTILE':
        return 'LightGBM Quantile';
      case 'MA4':
        return 'Trung bình 4 tuần (MA4)';
      case 'SeasonalNaive':
      case 'SEASONAL_NAIVE_52W':
        return 'Mùa vụ năm trước (52 tuần)';
      default:
        return code;
    }
  }

  inventoryStatusLabel(status: string | undefined): string {
    switch (status) {
      case 'OK':
        return 'Đủ tồn đáp ứng P50';
      case 'LOW_STOCK_WARNING':
        return 'Cảnh báo thiếu tồn';
      case 'INSUFFICIENT_INVENTORY_DATA':
        return 'Chưa đủ dữ liệu đối chiếu tồn';
      default:
        return 'Áp dụng cho Tất cả vùng (T+1)';
    }
  }
}
