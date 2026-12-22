import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DemandForecastApiService } from './demand-forecast-api.service';
import { environment } from '../../../environments/environment';

describe('DemandForecastApiService', () => {
  let service: DemandForecastApiService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), DemandForecastApiService],
    });
    service = TestBed.inject(DemandForecastApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('calls /vendor/demand with regionCode and horizonH query parameters', () => {
    let responseScope = '';
    service.getVendorDemand({ regionCode: 'CENTRAL', horizonH: 2, search: 'ST25' }).subscribe((res) => {
      responseScope = res.scope;
    });

    const req = httpMock.expectOne(
      (r) =>
        r.url === `${environment.apiUrl}/vendor/demand` &&
        r.params.get('regionCode') === 'CENTRAL' &&
        r.params.get('horizonH') === '2' &&
        r.params.get('search') === 'ST25',
    );
    expect(req.request.method).toBe('GET');
    req.flush({
      data: {
        scope: 'VENDOR',
        run: null,
        hasData: true,
        items: [],
        pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
      },
    });
    expect(responseScope).toBe('VENDOR');
  });

  it('calls /market/demand with myItemsOnly and sourceMode parameters', () => {
    let total = -1;
    service.getMarketDemand({ myItemsOnly: true, sourceMode: 'PBL6_EXPERIMENT', regionCode: 'ALL' }).subscribe((res) => {
      total = res.pagination.total;
    });

    const req = httpMock.expectOne(
      (r) =>
        r.url === `${environment.apiUrl}/market/demand` &&
        r.params.get('myItemsOnly') === 'true' &&
        r.params.get('sourceMode') === 'PBL6_EXPERIMENT',
    );
    expect(req.request.method).toBe('GET');
    req.flush({
      data: {
        scope: 'MARKET',
        run: null,
        hasData: true,
        items: [],
        pagination: { page: 1, limit: 20, total: 12, totalPages: 1 },
      },
    });
    expect(total).toBe(12);
  });

  it('calls admin vendor diagnostic endpoint with encoded vendorId and catalogItemCode', () => {
    let itemCode = '';
    service.getAdminVendorItemDetail('vendor-1', 'KGC-RIC-001', { regionCode: 'SOUTH' }).subscribe((res) => {
      itemCode = res.catalogItemCode;
    });

    const req = httpMock.expectOne(
      (r) =>
        r.url === `${environment.apiUrl}/admin/forecasts/demand/vendors/vendor-1/items/KGC-RIC-001` &&
        r.params.get('regionCode') === 'SOUTH',
    );
    expect(req.request.method).toBe('GET');
    req.flush({
      data: {
        scope: 'VENDOR',
        vendorId: 'vendor-1',
        vendorName: 'V1',
        catalogItemCode: 'KGC-RIC-001',
        seriesName: 'Gạo ST25',
        categorySlug: 'gao-ngu-coc',
        commodityCode: 'GAO',
        saleUnit: 'KG',
        skus: [],
        regionCode: 'SOUTH',
        regionName: 'Miền Nam',
        run: {
          runId: 'r1',
          runKey: 'rk1',
          modelVersion: 'lgbm',
          datasetVersion: 'v2.1',
          originWeekIndex: 156,
          originWeekStart: '2026-12-21',
          historyWeek0: '2023-12-25',
          historyWeekLast: '2026-12-14',
          timezone: 'Asia/Ho_Chi_Minh',
          publishedAt: '2026-12-21T00:00:00Z',
          ageDays: 0,
          isStale: false,
          isDemoSnapshot: true,
          hasSimulatedData: true,
          sourceBadge: 'Dữ liệu mô phỏng PBL6',
        },
        forecasts4w: [],
        history12w: [],
        regionComparison: [],
        inventoryCheck: { status: 'REGION_NOT_APPLICABLE', note: '' },
        marketReference: {
          scope: 'MARKET',
          referenceLevel: 'ITEM',
          seriesCode: 'KGC-RIC-001',
          seriesName: 'Gạo ST25',
          regionCode: 'SOUTH',
          regionName: 'Miền Nam',
          restricted: false,
          label: 'Tham khảo thị trường',
          forecasts4w: [],
        },
      },
    });
    expect(itemCode).toBe('KGC-RIC-001');
  });
});
