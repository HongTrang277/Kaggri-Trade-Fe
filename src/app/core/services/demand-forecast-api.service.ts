import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';

export type ForecastScope = 'VENDOR' | 'MARKET';
export type ForecastLevel = 'ITEM' | 'COMMODITY' | 'CATEGORY' | 'PLATFORM';
export type DemandForecastStatus =
  | 'OK'
  | 'LOW_HISTORY'
  | 'INSUFFICIENT_HISTORY'
  | 'RESTRICTED'
  | 'UNSUPPORTED_UNIT'
  | 'NO_DATA';

export interface DemandRunMeta {
  runId: string;
  runKey: string;
  modelVersion: string;
  datasetVersion: string;
  originWeekIndex: number;
  originWeekStart: string | null;
  historyWeek0: string | null;
  historyWeekLast: string | null;
  timezone: string;
  publishedAt: string;
  ageDays: number;
  isStale: boolean;
  isDemoSnapshot: boolean;
  hasSimulatedData: boolean;
  sourceBadge: string;
}

export interface VendorInventoryCheck {
  onHandKg?: number | null;
  reservedKg?: number | null;
  availableKg?: number | null;
  activeReservationKg?: number | null;
  committedDemoKg?: number;
  committedSimKg?: number;
  p50Kg?: number | null;
  expectedAdditionalKg?: number | null;
  shortfallKg?: number | null;
  status: string;
  note: string;
}

export interface DemandForecastRow {
  id: string;
  scope: ForecastScope;
  level: ForecastLevel;
  vendorId?: string | null;
  vendorName?: string | null;
  skus?: string[];
  seriesCode: string;
  seriesName: string;
  catalogItemCode: string | null;
  commodityCode: string | null;
  categorySlug: string | null;
  regionCode: string;
  regionName: string;
  saleUnit: string;
  originWeekStart: string | null;
  horizonH: number;
  targetWeekIndex: number;
  targetWeekStart: string | null;
  validHistoryWeeks: number;
  contributingVendors13wDemo: number;
  contributingVendors13wAll: number;
  status: DemandForecastStatus;
  statusReason: string | null;
  committedQtyKg: number | null;
  committedDemoQtyKg: number | null;
  committedSimQtyKg: number | null;
  p10: number | null;
  p50: number | null;
  p90: number | null;
  expectedAdditionalKg: number | null;
  recent4wAvgKg: number | null;
  trendDiffKg: number | null;
  trendPct: number | null;
  method: string;
  simulatedSharePct: number | null;
  hasSimulatedData: boolean;
  restricted: boolean;
  inventoryCheck?: VendorInventoryCheck | null;
}

export interface DemandHistoryPoint {
  weekIndex: number;
  weekStart: string | null;
  orderedQtyKg: number | null;
  demoQtyKg: number;
  simQtyKg: number;
  unmetQtyKg: number;
  stockoutFlag: boolean;
}

export interface DemandFilterOption {
  code?: string;
  slug?: string;
  name: string;
  categorySlug?: string;
}

export interface DemandItemFilterOption {
  catalogItemCode: string | null;
  name: string;
  categorySlug: string | null;
  commodityCode: string | null;
  saleUnit: string;
  skus?: string[];
  regions?: string[];
  statuses?: string[];
  status?: DemandForecastStatus;
}

export interface VendorDemandFiltersResponse {
  scope: 'VENDOR';
  vendorId: string;
  vendorName: string | null;
  run: DemandRunMeta | null;
  hasData: boolean;
  emptyMessage?: string;
  items: DemandItemFilterOption[];
  categories: Array<{ slug: string; name: string }>;
  commodities: Array<{ code: string; name: string; categorySlug: string }>;
  regions: Array<{ code: string; name: string }>;
  horizons: number[];
  statuses: string[];
}

export interface MarketDemandFiltersResponse {
  scope: 'MARKET';
  run: DemandRunMeta | null;
  hasData: boolean;
  emptyMessage?: string;
  categories: Array<{ slug: string; name: string }>;
  commodities: Array<{ code: string; name: string; categorySlug: string }>;
  items: DemandItemFilterOption[];
  regions: Array<{ code: string; name: string }>;
  horizons: number[];
  statuses: string[];
  supportsMyItemsOnly: boolean;
}

export interface DemandListResponse {
  scope: ForecastScope;
  vendorId?: string;
  vendorName?: string | null;
  level?: ForecastLevel;
  regionCode?: string;
  regionName?: string;
  sourceMode?: string;
  run: DemandRunMeta | null;
  hasData: boolean;
  emptyMessage?: string;
  items: DemandForecastRow[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface MarketReferencePanel {
  scope: 'MARKET';
  referenceLevel: ForecastLevel;
  seriesCode: string;
  seriesName: string;
  regionCode: string;
  regionName: string;
  restricted: boolean;
  label: string;
  reason?: string;
  forecasts4w: DemandForecastRow[];
}

export interface VendorDemandDetailResponse {
  scope: 'VENDOR';
  vendorId: string;
  vendorName: string;
  catalogItemCode: string;
  seriesName: string;
  categorySlug: string | null;
  commodityCode: string | null;
  saleUnit: string;
  skus: string[];
  regionCode: string;
  regionName: string;
  run: DemandRunMeta;
  forecasts4w: DemandForecastRow[];
  history12w: DemandHistoryPoint[];
  regionComparison: DemandForecastRow[];
  inventoryCheck: VendorInventoryCheck;
  marketReference: MarketReferencePanel;
}

export interface MarketDemandDetailResponse {
  scope: 'MARKET';
  level: ForecastLevel;
  catalogItemCode: string;
  seriesName: string;
  categorySlug: string | null;
  commodityCode: string | null;
  saleUnit: string;
  regionCode: string;
  regionName: string;
  sourceMode: string;
  restricted: boolean;
  run: DemandRunMeta;
  forecasts4w: DemandForecastRow[];
  history12w: DemandHistoryPoint[];
  regionComparison: DemandForecastRow[];
}

export interface AdminDemandRunSummary {
  id: string;
  runKey: string;
  status: string;
  modelVersion: string;
  datasetVersion: string;
  datasetInputDigest: string | null;
  originWeekIndex: number;
  originWeekStart: string | null;
  historyWeek0: string | null;
  historyWeekLast: string | null;
  timezone: string;
  seed: number;
  isDemoSnapshot: boolean;
  hasSimulatedData: boolean;
  counts: Record<string, number> | null;
  errorMessage: string | null;
  startedAt: string;
  publishedAt: string | null;
}

export interface MetricBlock {
  n: number;
  actual_sum?: number;
  MAE: number | null;
  RMSE: number | null;
  WAPE: number | null;
  Bias_pct: number | null;
  Pinball_mean: number | null;
  Pinball_P10?: number | null;
  Pinball_P50?: number | null;
  Pinball_P90?: number | null;
  Coverage_P10_P90: number | null;
  Mean_Interval_Width: number | null;
}

export interface ScopeModelMetrics {
  overallItemRegion?: MetricBlock;
  byHorizon?: Record<string, MetricBlock>;
  byRegion?: Record<string, MetricBlock>;
  byLevel?: Record<string, MetricBlock>;
  byHistoryStatus?: Record<string, MetricBlock>;
  equalWeightVendorMeanMAE?: number | null;
  zeroActualRate?: number | null;
}

export interface AdminRunMetricsResponse {
  run: DemandRunMeta;
  selectedMethods: Record<string, { selected: string; validationCandidates?: Record<string, unknown> }> | null;
  metricsSummary: {
    evaluatedAtOriginRange?: [number, number];
    testOriginsCount?: number;
    testEvaluatedRowCount?: number;
    testExcludedInsufficientCount?: number;
    seasonalNaiveFallbackRate?: number;
    VENDOR?: Record<string, ScopeModelMetrics>;
    MARKET?: Record<string, ScopeModelMetrics>;
  } | null;
  counts: Record<string, number> | null;
  coverageBreakdown: {
    byScopeAndStatus: Array<{ scope: ForecastScope; status: DemandForecastStatus; seriesCount: number }>;
    marketItemRegionRestrictedDemoOnly: number;
    marketItemRegionRestrictedWithSim: number;
  };
  vendors: Array<{ id: string; displayName: string }>;
}

export interface VendorDemandQuery {
  catalogItemCode?: string;
  categorySlug?: string;
  commodityCode?: string;
  regionCode?: string;
  horizonH?: number;
  status?: string;
  inventoryAlertOnly?: boolean;
  search?: string;
  page?: number;
  limit?: number;
}

export interface MarketDemandQuery {
  level?: ForecastLevel;
  catalogItemCode?: string;
  categorySlug?: string;
  commodityCode?: string;
  regionCode?: string;
  horizonH?: number;
  status?: string;
  trend?: 'UP' | 'DOWN' | 'FLAT';
  myItemsOnly?: boolean;
  sourceMode?: 'PBL6_EXPERIMENT' | 'DEMO_ONLY';
  search?: string;
  page?: number;
  limit?: number;
}

export interface DemandDetailQuery {
  regionCode?: string;
  sourceMode?: 'PBL6_EXPERIMENT' | 'DEMO_ONLY';
}

@Injectable({ providedIn: 'root' })
export class DemandForecastApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;

  private buildParams(query: Record<string, string | number | boolean | undefined | null>): HttpParams {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    }
    return params;
  }

  getVendorFilters(): Observable<VendorDemandFiltersResponse> {
    return this.http
      .get<ApiResponse<VendorDemandFiltersResponse>>(`${this.baseUrl}/vendor/demand/filters`)
      .pipe(map((res) => res.data));
  }

  getVendorDemand(query: VendorDemandQuery = {}): Observable<DemandListResponse> {
    const params = this.buildParams(query as Record<string, string | number | boolean | undefined>);
    return this.http
      .get<ApiResponse<DemandListResponse>>(`${this.baseUrl}/vendor/demand`, { params })
      .pipe(map((res) => res.data));
  }

  getVendorItemDetail(catalogItemCode: string, query: DemandDetailQuery = {}): Observable<VendorDemandDetailResponse> {
    const params = this.buildParams(query as Record<string, string | undefined>);
    return this.http
      .get<ApiResponse<VendorDemandDetailResponse>>(
        `${this.baseUrl}/vendor/demand/items/${encodeURIComponent(catalogItemCode)}`,
        { params },
      )
      .pipe(map((res) => res.data));
  }

  getMarketFilters(): Observable<MarketDemandFiltersResponse> {
    return this.http
      .get<ApiResponse<MarketDemandFiltersResponse>>(`${this.baseUrl}/market/demand/filters`)
      .pipe(map((res) => res.data));
  }

  getMarketDemand(query: MarketDemandQuery = {}): Observable<DemandListResponse> {
    const params = this.buildParams(query as Record<string, string | number | boolean | undefined>);
    return this.http
      .get<ApiResponse<DemandListResponse>>(`${this.baseUrl}/market/demand`, { params })
      .pipe(map((res) => res.data));
  }

  getMarketItemDetail(catalogItemCode: string, query: DemandDetailQuery = {}): Observable<MarketDemandDetailResponse> {
    const params = this.buildParams(query as Record<string, string | undefined>);
    return this.http
      .get<ApiResponse<MarketDemandDetailResponse>>(
        `${this.baseUrl}/market/demand/items/${encodeURIComponent(catalogItemCode)}`,
        { params },
      )
      .pipe(map((res) => res.data));
  }

  getAdminRuns(): Observable<{ runs: AdminDemandRunSummary[] }> {
    return this.http
      .get<ApiResponse<{ runs: AdminDemandRunSummary[] }>>(`${this.baseUrl}/admin/forecasts/demand/runs`)
      .pipe(map((res) => res.data));
  }

  getAdminRunMetrics(runId: string): Observable<AdminRunMetricsResponse> {
    return this.http
      .get<ApiResponse<AdminRunMetricsResponse>>(
        `${this.baseUrl}/admin/forecasts/demand/runs/${encodeURIComponent(runId)}/metrics`,
      )
      .pipe(map((res) => res.data));
  }

  getAdminVendorItemDetail(
    vendorId: string,
    catalogItemCode: string,
    query: DemandDetailQuery = {},
  ): Observable<VendorDemandDetailResponse> {
    const params = this.buildParams(query as Record<string, string | undefined>);
    return this.http
      .get<ApiResponse<VendorDemandDetailResponse>>(
        `${this.baseUrl}/admin/forecasts/demand/vendors/${encodeURIComponent(vendorId)}/items/${encodeURIComponent(catalogItemCode)}`,
        { params },
      )
      .pipe(map((res) => res.data));
  }
}
