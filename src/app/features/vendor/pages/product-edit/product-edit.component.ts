import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { CatalogApiService } from '../../../../core/services/catalog-api.service';
import { VendorApiService, VendorProductInput } from '../../../../core/services/vendor-api.service';
import {
  CommodityItem,
  CommodityVarietyItem,
  MarketRegionItem,
  PriceTierInput,
  ProductCategory,
  ProductGradeItem,
  VendorWarehouseItem,
} from '../../../../shared/models/product.model';
import { PaymentPolicyFieldsComponent } from '../../components/payment-policy-fields/payment-policy-fields.component';
import { PaymentPolicyDraft, StorePaymentPolicy } from '../../../../shared/models/payment-policy.model';
import { SaleUnitPipe } from '../../../../shared/pipes/sale-unit.pipe';
import { ToastService } from '../../../../shared/components/toast/toast.service';

const MAX_PRICE_TIERS = 5;

interface PriceTierRow {
  id: number;
  minQuantity: number | null;
  unitPriceVnd: number | null;
}

@Component({
  selector: 'app-vendor-product-edit',
  imports: [FormsModule, RouterLink, PaymentPolicyFieldsComponent, SaleUnitPipe],
  templateUrl: './product-edit.component.html',
  styleUrl: './product-edit.component.scss',
})
export class VendorProductEditComponent {
  private readonly router = inject(Router);
  private readonly api = inject(VendorApiService);
  private readonly toast = inject(ToastService);
  private readonly catalog = inject(CatalogApiService);
  private readonly destroyRef = inject(DestroyRef);

  id = inject(ActivatedRoute).snapshot.paramMap.get('id');
  readonly categories = signal<ProductCategory[]>([]);
  readonly commodities = signal<CommodityItem[]>([]);
  readonly varieties = signal<CommodityVarietyItem[]>([]);
  readonly grades = signal<ProductGradeItem[]>([]);
  readonly regions = signal<MarketRegionItem[]>([]);
  readonly warehouses = signal<VendorWarehouseItem[]>([]);

  readonly provinces = computed(() =>
    this.regions().flatMap((r) => r.provinces.map((p) => ({ ...p, regionName: r.name }))),
  );

  readonly busy = signal(false);
  readonly error = signal('');
  readonly ready = signal(false);
  readonly photoPreview = signal<string | null>(null);

  photo?: File;
  hasPhoto = false;
  quantity = 0;
  stockSaved = !!this.id;
  readonly maxPriceTiers = MAX_PRICE_TIERS;
  priceTiers: PriceTierRow[] = [];
  private nextTierId = 0;
  readonly paymentPolicy = new PaymentPolicyDraft(true);
  form: VendorProductInput = {
    name: '',
    categoryId: '',
    commodityId: '',
    varietyId: '',
    gradeId: '',
    originProvinceCode: '',
    warehouseId: '',
    processingForm: '',
    packWeightKg: undefined,
    description: '',
    originProvince: '',
    saleUnit: 'KG',
    unitPriceVnd: 0,
    minimumOrderQuantity: 1,
    packagingDescription: '',
    storageCondition: '',
  };

  constructor() {
    this.destroyRef.onDestroy(() => {
      const url = this.photoPreview();
      if (url) URL.revokeObjectURL(url);
    });
    void this.load();
  }

  onPhotoSelected(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const prev = this.photoPreview();
    if (prev) URL.revokeObjectURL(prev);
    this.photo = file;
    this.photoPreview.set(URL.createObjectURL(file));
  }

  addPriceTier(tier?: PriceTierInput): void {
    this.priceTiers.push({ id: this.nextTierId++, minQuantity: tier?.minQuantity ?? null, unitPriceVnd: tier?.unitPriceVnd ?? null });
  }

  removePriceTier(tier: PriceTierRow): void {
    this.priceTiers = this.priceTiers.filter((row) => row !== tier);
  }

  /** Lỗi đầu tiên của bảng khung giá; rỗng khi hợp lệ hoặc còn ô chưa nhập. */
  get priceTierError(): string {
    let quantity = Number(this.form.minimumOrderQuantity);
    let price = Number(this.form.unitPriceVnd);
    for (const [index, tier] of this.priceTiers.entries()) {
      if (tier.minQuantity == null || tier.unitPriceVnd == null) return '';
      if (tier.minQuantity <= quantity) return `Khung ${index + 1}: số lượng phải lớn hơn ${index ? `khung ${index}` : 'mức đặt tối thiểu'}.`;
      if (tier.unitPriceVnd >= price) return `Khung ${index + 1}: đơn giá phải thấp hơn ${index ? `khung ${index}` : 'đơn giá sỉ'}.`;
      if (this.form.saleUnit !== 'KG' && !Number.isInteger(tier.minQuantity)) return `Khung ${index + 1}: số lượng phải là số nguyên.`;
      quantity = tier.minQuantity;
      price = tier.unitPriceVnd;
    }
    return '';
  }

  async onCategoryChange(categoryId: string): Promise<void> {
    this.form.categoryId = categoryId;
    this.form.commodityId = '';
    this.form.varietyId = '';
    this.varieties.set([]);
    if (!categoryId) {
      this.commodities.set([]);
      return;
    }
    try {
      this.commodities.set(await firstValueFrom(this.catalog.getCommodities(categoryId)));
    } catch {
      this.commodities.set([]);
    }
  }

  async onCommodityChange(commodityId: string): Promise<void> {
    this.form.commodityId = commodityId;
    this.form.varietyId = '';
    if (!commodityId) {
      this.varieties.set([]);
      return;
    }
    const selected = this.commodities().find((c) => c.id === commodityId);
    if (selected?.defaultSaleUnit && !this.id) {
      this.form.saleUnit = selected.defaultSaleUnit;
    }
    try {
      this.varieties.set(await firstValueFrom(this.catalog.getVarieties(commodityId)));
    } catch {
      this.varieties.set([]);
    }
  }

  onOriginProvinceChange(code: string): void {
    this.form.originProvinceCode = code;
    const found = this.provinces().find((p) => p.code === code);
    if (found) {
      this.form.originProvince = found.name;
    }
  }

  private async load() {
    try {
      const [cats, grades, regions, warehouses] = await Promise.all([
        firstValueFrom(this.catalog.getVendorCategories()),
        firstValueFrom(this.catalog.getGrades()),
        firstValueFrom(this.catalog.getMarketRegions()),
        firstValueFrom(this.api.getWarehouses()).catch(() => [] as VendorWarehouseItem[]),
      ]);
      this.categories.set(cats);
      this.grades.set(grades);
      this.regions.set(regions);
      this.warehouses.set(warehouses);

      const paymentPolicy = await firstValueFrom(this.api.getPaymentPolicy(this.id));
      this.paymentPolicy.apply('storePolicy' in paymentPolicy ? paymentPolicy : { storePolicy: paymentPolicy as StorePaymentPolicy, productPolicy: null });

      if (!this.id && warehouses.length) {
        const primary = warehouses.find((w) => w.isPrimary) ?? warehouses[0];
        this.form.warehouseId = primary.id;
        this.form.originProvinceCode = primary.provinceCode;
        this.form.originProvince = primary.province?.name || '';
      }

      if (this.id) {
        const product = await firstValueFrom(this.api.getProductDetail(this.id));
        const rev = product.revisions[0];
        if (rev.status === 'PENDING_REVIEW') {
          this.error.set('Sản phẩm đang chờ quản trị viên xét duyệt.');
          return;
        }
        this.hasPhoto = !!rev.images.length;
        if (rev.categoryId) {
          this.commodities.set(await firstValueFrom(this.catalog.getCommodities(rev.categoryId)).catch(() => []));
        }
        if (rev.commodityId) {
          this.varieties.set(await firstValueFrom(this.catalog.getVarieties(rev.commodityId)).catch(() => []));
        }
        this.form = {
          name: rev.name,
          categoryId: rev.categoryId,
          commodityId: rev.commodityId ?? '',
          varietyId: rev.varietyId ?? '',
          gradeId: rev.gradeId ?? '',
          originProvinceCode: rev.originProvinceCode ?? '',
          warehouseId: rev.warehouseId ?? '',
          processingForm: rev.processingForm ?? '',
          packWeightKg: rev.packWeightKg != null ? Number(rev.packWeightKg) : undefined,
          description: rev.description,
          originProvince: rev.originProvince,
          saleUnit: rev.saleUnit,
          unitPriceVnd: Number(rev.unitPriceVnd),
          minimumOrderQuantity: Number(rev.minimumOrderQuantity),
          packagingDescription: rev.packagingDescription,
          storageCondition: rev.storageCondition,
          shelfLifeDays: rev.shelfLifeDays ?? undefined,
        };
        for (const tier of (rev.priceTiers ?? []) as PriceTierInput[]) this.addPriceTier(tier);
      }
      this.ready.set(true);
    } catch {
      this.error.set('Không tải được thông tin sản phẩm.');
    }
  }

  private buildPayload(): VendorProductInput {
    const payload: VendorProductInput = {
      name: this.form.name.trim(),
      categoryId: this.form.categoryId,
      commodityId: this.form.commodityId || null,
      varietyId: this.form.varietyId || null,
      gradeId: this.form.gradeId || null,
      originProvinceCode: this.form.originProvinceCode || null,
      warehouseId: this.form.warehouseId || null,
      processingForm: this.form.processingForm?.trim() || null,
      packWeightKg: this.form.packWeightKg ? Number(this.form.packWeightKg) : null,
      description: this.form.description.trim(),
      originProvince: this.form.originProvince?.trim() || undefined,
      saleUnit: this.form.saleUnit,
      unitPriceVnd: Number(this.form.unitPriceVnd),
      priceTiers: this.priceTiers.map((tier) => ({ minQuantity: Number(tier.minQuantity), unitPriceVnd: Number(tier.unitPriceVnd) })),
      minimumOrderQuantity: Number(this.form.minimumOrderQuantity),
      packagingDescription: this.form.packagingDescription?.trim() || undefined,
      storageCondition: this.form.storageCondition?.trim() || undefined,
      shelfLifeDays: this.form.shelfLifeDays ? Number(this.form.shelfLifeDays) : undefined,
    };
    return payload;
  }

  async submit() {
    if (this.busy() || !this.ready()) return;
    if (!this.form.commodityId) {
      this.error.set('Vui lòng chọn Loại nông sản chuẩn trước khi gửi duyệt.');
      return;
    }
    if (this.priceTierError) {
      this.error.set(this.priceTierError);
      return;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      const payload = this.buildPayload();
      if (this.id) await firstValueFrom(this.api.updateProduct(this.id, payload));
      else {
        const created = await firstValueFrom(this.api.createProduct(payload));
        this.id = created.id;
      }
      const id = this.id!;
      if (this.paymentPolicy.changed) {
        this.paymentPolicy.apply(await firstValueFrom(this.api.savePaymentPolicy(id, this.paymentPolicy.payload())));
      }
      if (this.photo) {
        await firstValueFrom(this.api.uploadProductImage(id, this.photo, { isMain: true, altText: this.form.name }));
        this.hasPhoto = true;
        this.photo = undefined;
      }
      if (!this.stockSaved && this.quantity > 0) {
        const stock = await firstValueFrom(this.api.getInventory(id));
        if (Number(stock.onHandQuantity) === 0) {
          await firstValueFrom(this.api.adjustInventory(id, this.quantity, 'Nhập kho ban đầu'));
        }
        this.stockSaved = true;
      }
      await firstValueFrom(this.api.submitProduct(id));
      this.toast.success('Sản phẩm đã được gửi quản trị viên kiểm duyệt', 'Đã gửi duyệt');
      await this.router.navigate(['/vendor/products']);
    } catch (err: any) {
      this.error.set(err.error?.error?.message || 'Chưa gửi duyệt được. Vui lòng kiểm tra dữ liệu và thử lại.');
    } finally {
      this.busy.set(false);
    }
  }
}
