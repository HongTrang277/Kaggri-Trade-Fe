import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { Observable } from 'rxjs';
import { RecurringOrderApiService } from '../../../../core/services/recurring-order-api.service';
import { ConfirmDialogComponent } from '../../../../shared/components/confirm-dialog/confirm-dialog.component';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { Product } from '../../../../shared/models/product.model';
import {
  OCCURRENCE_STATUS_LABELS,
  RECURRING_STATUS_LABELS,
  RecurringOrder,
  describeSchedule,
} from '../../../../shared/models/recurring-order.model';
import { NumberDotPipe, PricePipe } from '../../../../shared/pipes/price.pipe';
import { SaleUnitPipe } from '../../../../shared/pipes/sale-unit.pipe';
import { RecurringOrderFormComponent } from '../../components/recurring-order-form/recurring-order-form.component';
import { BuyerDataService } from '../../services/buyer-data.service';
import { extractApiError } from '../../utils/debt-labels';

@Component({
  selector: 'app-subscriptions',
  standalone: true,
  imports: [DatePipe, RouterModule, PricePipe, NumberDotPipe, SaleUnitPipe, ConfirmDialogComponent, RecurringOrderFormComponent],
  templateUrl: './subscriptions.component.html',
  styleUrl: './subscriptions.component.scss',
})
export class SubscriptionsComponent implements OnInit {
  private readonly api = inject(RecurringOrderApiService);
  private readonly buyerData = inject(BuyerDataService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly statusLabels = RECURRING_STATUS_LABELS;
  readonly occurrenceLabels = OCCURRENCE_STATUS_LABELS;
  readonly describeSchedule = describeSchedule;

  readonly schedules = signal<RecurringOrder[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly busy = signal(false);
  readonly occurrenceError = signal<string | null>(null);
  /** Sản phẩm đang lập lịch, mở từ trang chi tiết sản phẩm qua ?product=. */
  readonly formProduct = signal<Product | null>(null);
  readonly cancelTarget = signal<RecurringOrder | null>(null);

  readonly waiting = computed(() =>
    this.schedules()
      .flatMap((schedule) =>
        schedule.occurrences
          .filter((occurrence) => occurrence.status === 'AWAITING_BUYER')
          .map((occurrence) => ({ schedule, occurrence })),
      )
      .sort((a, b) => a.occurrence.deliveryDate.localeCompare(b.occurrence.deliveryDate)),
  );

  ngOnInit(): void {
    this.load();
    const product = this.route.snapshot.queryParamMap.get('product');
    if (product) {
      this.buyerData.getProductById(product).subscribe((found) => {
        if (found) this.formProduct.set(found);
        else this.toast.error('Không tải được sản phẩm để lập lịch.', 'Lỗi');
      });
    }
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.api.list().subscribe({
      next: (schedules) => {
        this.schedules.set(schedules);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.loadError.set(extractApiError(err, 'Không tải được danh sách đơn định kỳ.').message);
      },
    });
  }

  closeForm(): void {
    this.formProduct.set(null);
    void this.router.navigate([], { relativeTo: this.route, queryParams: {}, replaceUrl: true });
  }

  onCreated(schedule: RecurringOrder): void {
    this.schedules.update((list) => [schedule, ...list]);
    this.closeForm();
  }

  /** Tạo báo giá theo giá và tồn kho hiện tại rồi chuyển sang checkout để chọn cách thanh toán. */
  confirmOccurrence(occurrenceId: string): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.occurrenceError.set(null);
    this.api.quoteOccurrence(occurrenceId).subscribe({
      next: (quote) => {
        this.busy.set(false);
        void this.router.navigate(['/buyer/checkout'], { queryParams: { quoteId: quote.id } });
      },
      error: (err) => {
        const message = extractApiError(err, 'Chưa tạo được báo giá cho kỳ giao này.').message;
        this.busy.set(false);
        this.occurrenceError.set(message);
      },
    });
  }

  skipOccurrence(occurrenceId: string): void {
    this.run(this.api.skipOccurrence(occurrenceId), 'Đã bỏ qua kỳ giao này.');
  }

  pause(schedule: RecurringOrder): void {
    this.run(this.api.changeState(schedule.id, 'pause'), 'Lịch đã tạm dừng.');
  }

  resume(schedule: RecurringOrder): void {
    this.run(this.api.changeState(schedule.id, 'resume'), 'Lịch đã chạy lại.');
  }

  confirmCancel(): void {
    const schedule = this.cancelTarget();
    this.cancelTarget.set(null);
    if (schedule) this.run(this.api.changeState(schedule.id, 'cancel'), 'Đã hủy lịch định kỳ.');
  }

  private run(request: Observable<RecurringOrder>, message: string): void {
    if (this.busy()) return;
    this.busy.set(true);
    request.subscribe({
      next: (updated) => {
        this.busy.set(false);
        this.schedules.update((list) => list.map((item) => (item.id === updated.id ? updated : item)));
        this.toast.success(message);
      },
      error: (err) => this.fail(err, 'Không thực hiện được thao tác.'),
    });
  }

  /** Lỗi thường do trạng thái đã đổi ở nơi khác nên tải lại danh sách. */
  private fail(err: unknown, fallback: string): void {
    this.busy.set(false);
    this.toast.error(extractApiError(err, fallback).message);
    this.load();
  }
}
