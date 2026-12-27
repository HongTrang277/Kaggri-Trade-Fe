import { CommonModule } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminApiService, ProductDecision } from '../../../../core/services/admin-api.service';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { PriceTierInput } from '../../../../shared/models/product.model';
import { SaleUnitPipe } from '../../../../shared/pipes/sale-unit.pipe';

interface PendingProduct {
  id: string;
  vendor: { displayName: string };
  revisions: Array<{
    id: string;
    name: string;
    description: string;
    unitPriceVnd: number;
    priceTiers: PriceTierInput[] | null;
    saleUnit: string;
    originProvince: string;
    minimumOrderQuantity: string;
    packagingDescription?: string;
    storageCondition?: string;
    variety?: string | null;
    grade?: string | null;
    category?: { id: string; name: string } | null;
    commodity?: { id: string; name: string; code: string } | null;
    commodityVariety?: { id: string; name: string } | null;
    productGrade?: { id: string; name: string } | null;
    warehouse?: { id: string; name: string } | null;
    images: Array<{ id: string; storageKey: string }>;
  }>;
}

@Component({
  imports: [CommonModule, FormsModule, SaleUnitPipe],
  templateUrl: './moderation.component.html'
})
export class AdminModerationComponent {
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly rows = signal<PendingProduct[]>([]);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly previews = signal<Record<string, string>>({});
  readonly lightboxImage = signal<{ url: string; title: string } | null>(null);

  reasons: Record<string, string> = {};
  page = 1;
  total = 0;

  constructor() {
    this.destroyRef.onDestroy(() => this.clearImages());
    this.load();
  }

  private clearImages() {
    Object.values(this.previews()).forEach(url => URL.revokeObjectURL(url));
    this.previews.set({});
  }

  private loadImages() {
    this.clearImages();
    for (const row of this.rows()) {
      const rev = row.revisions?.[0];
      if (!rev) continue;
      for (const image of rev.images || []) {
        if (image.storageKey.startsWith('https://') || image.storageKey.startsWith('http://')) continue;
        this.api.getReviewImage(row.id, image.id).subscribe({
          next: file => {
            if (this.destroyRef.destroyed || !this.rows().includes(row)) return;
            this.previews.update(previous => ({ ...previous, [image.id]: URL.createObjectURL(file) }));
          },
          error: () => this.error.set('Có ảnh revision chưa tải được. Vui lòng kiểm tra trước khi duyệt.')
        });
      }
    }
  }

  imageUrl(image: { id: string; storageKey: string }): string | null {
    if (image.storageKey.startsWith('https://') || image.storageKey.startsWith('http://')) {
      return image.storageKey;
    }
    return this.previews()[image.id] || null;
  }

  load(page = this.page) {
    this.error.set('');
    this.busy.set(true);
    this.api.listProducts({ page, limit: 10, reviewStatus: 'PENDING_REVIEW' }).subscribe({
      next: result => {
        this.total = result.pagination?.total ?? 0;
        this.page = page;
        this.rows.set(result.items);
        this.loadImages();
        this.busy.set(false);
      },
      error: () => {
        this.error.set('Không tải được danh sách hồ sơ chờ kiểm duyệt.');
        this.busy.set(false);
      }
    });
  }

  decide(row: PendingProduct, decision: ProductDecision) {
    const reason = this.reasons[row.id]?.trim();
    if (this.busy()) return;
    if (!reason && decision !== 'APPROVE') {
      this.error.set('Vui lòng nhập lý do rõ ràng khi yêu cầu chỉnh sửa hoặc từ chối sản phẩm.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.api.decideProductRevision(row.id, row.revisions[0].id, decision, reason).subscribe({
      next: () => {
        const msg =
          decision === 'APPROVE'
            ? `Đã phê duyệt niêm yết "${row.revisions[0].name}".`
            : decision === 'NEEDS_CHANGES'
              ? `Đã gửi yêu cầu chỉnh sửa cho "${row.revisions[0].name}".`
              : `Đã từ chối hồ sơ "${row.revisions[0].name}".`;
        this.toast.success(msg, 'Kiểm duyệt sản phẩm');
        delete this.reasons[row.id];
        this.load(this.rows().length === 1 && this.page > 1 ? this.page - 1 : this.page);
      },
      error: err => {
        this.error.set(err.error?.error?.message || 'Quyết định chưa được lưu. Hãy tải lại hồ sơ.');
        this.busy.set(false);
      }
    });
  }
}
