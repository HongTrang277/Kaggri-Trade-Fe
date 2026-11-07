import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { CheckoutApi } from './trade-api.service';
import { Page, Quote, label, errorMessage } from './trade.models';
import { PricePipe } from '../../shared/pipes/price.pipe';
@Component({
  selector: 'app-quotes',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, PricePipe],
  host: { class: 'trade-ui' },
  template: `<div class="commerce">
    <a class="back" routerLink="/buyer/cart">← Về giỏ hàng</a>
    <header class="page-heading">
      <div>
        <h1>Báo giá đã lưu</h1>
        <p>Xem lại giá và phí giao trước khi đặt hàng.</p>
      </div>
      <button (click)="load()" [disabled]="loading()">Cập nhật</button>
    </header>
    <label class="inline-label"
      >Trạng thái<select
        aria-label="Trạng thái báo giá"
        [(ngModel)]="status"
        (ngModelChange)="page = 1; load()"
      >
        <option value="">Tất cả</option>
        <option value="ACTIVE">Còn hiệu lực</option>
        <option value="EXPIRED">Hết hạn</option>
        <option value="CONSUMED">Đã tạo đơn</option>
      </select></label
    >
    @if (error()) {
      <p class="error" role="alert">{{ error() }} <button (click)="load()">Thử lại</button></p>
    }
    @if (loading()) {
      <p class="empty" role="status">Đang tải báo giá…</p>
    } @else if (error()) {
    } @else if (!data()?.items?.length) {
      <div class="empty">
        <h2>Chưa có báo giá phù hợp</h2>
        <a routerLink="/buyer/cart">Chọn hàng trong giỏ</a>
      </div>
    } @else {
      <div class="quote-list">
        @for (q of data()!.items; track q.id) {
          <article class="saved-quote">
            <div>
              <h2>{{ label(q.checkoutType) }}</h2>
              <p class="muted">
                {{ q.items.length }} dòng hàng · Hiệu lực đến
                {{ q.expiresAt | date: 'dd/MM/yyyy HH:mm' }}
              </p>
              <span class="status">{{
                q.isConsumed ? 'Đã tạo đơn' : q.isExpired ? 'Hết hạn' : 'Còn hiệu lực'
              }}</span>
            </div>
            <strong>{{ q.totalVnd | price }}</strong
            ><a class="secondary" routerLink="/buyer/checkout" [queryParams]="{ quotes: q.id }"
              >Xem báo giá →</a
            >
          </article>
        }
      </div>
      <nav class="pagination" aria-label="Phân trang báo giá">
        <button [disabled]="page <= 1" (click)="page = page - 1; load()">← Trước</button
        ><span>{{ page }} / {{ data()!.totalPages || 1 }}</span
        ><button [disabled]="page >= data()!.totalPages" (click)="page = page + 1; load()">
          Sau →
        </button>
      </nav>
    }
  </div>`,
})
export class QuotesPage {
  private api = inject(CheckoutApi);
  data = signal<Page<Quote> | null>(null);
  loading = signal(false);
  error = signal('');
  page = 1;
  status = '';
  label = label;
  private revision = 0;
  constructor() {
    void this.load();
  }
  async load() {
    const revision = ++this.revision;
    this.loading.set(true);
    this.data.set(null);
    this.error.set('');
    try {
      const result = await firstValueFrom(this.api.list(this.page, this.status));
      if (revision === this.revision) this.data.set(result);
    } catch (e) {
      if (revision === this.revision) this.error.set(errorMessage(e));
    } finally {
      if (revision === this.revision) this.loading.set(false);
    }
  }
}
