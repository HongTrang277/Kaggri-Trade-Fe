import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { Observable } from 'rxjs';
import { RecurringOrderApiService } from '../../../../core/services/recurring-order-api.service';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import {
  OCCURRENCE_STATUS_LABELS,
  RECURRING_STATUS_LABELS,
  RecurringOrder,
  describeSchedule,
} from '../../../../shared/models/recurring-order.model';
import { NumberDotPipe, PricePipe } from '../../../../shared/pipes/price.pipe';
import { SaleUnitPipe } from '../../../../shared/pipes/sale-unit.pipe';
import { extractApiError } from '../../../buyer/utils/debt-labels';

@Component({
  selector: 'app-vendor-subscriptions',
  standalone: true,
  imports: [DatePipe, FormsModule, RouterModule, PricePipe, NumberDotPipe, SaleUnitPipe],
  templateUrl: './subscriptions.component.html',
  styleUrl: './subscriptions.component.scss',
})
export class VendorSubscriptionsComponent implements OnInit {
  private readonly api = inject(RecurringOrderApiService);
  private readonly toast = inject(ToastService);

  readonly statusLabels = RECURRING_STATUS_LABELS;
  readonly occurrenceLabels = OCCURRENCE_STATUS_LABELS;
  readonly describeSchedule = describeSchedule;

  private readonly schedules = signal<RecurringOrder[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly busy = signal(false);
  readonly rejectingId = signal<string | null>(null);
  rejectReason = '';

  /** Lịch chờ phản hồi luôn nằm trên cùng. */
  readonly sorted = computed(() => {
    const isPending = (item: RecurringOrder) => Number(item.status === 'PENDING_VENDOR');
    return [...this.schedules()].sort((a, b) => isPending(b) - isPending(a));
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.api.listForVendor().subscribe({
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

  accept(id: string): void {
    this.run(this.api.accept(id), 'Đã nhận cung ứng theo lịch.');
  }

  startReject(id: string): void {
    this.rejectReason = '';
    this.rejectingId.set(id);
  }

  submitReject(id: string): void {
    if (this.rejectReason.trim()) this.run(this.api.reject(id, this.rejectReason.trim()), 'Đã từ chối lịch định kỳ.');
  }

  private run(request: Observable<RecurringOrder>, message: string): void {
    if (this.busy()) return;
    this.busy.set(true);
    request.subscribe({
      next: (updated) => {
        this.busy.set(false);
        this.rejectingId.set(null);
        this.schedules.update((list) => list.map((item) => (item.id === updated.id ? updated : item)));
        this.toast.success(message);
      },
      error: (err) => {
        this.busy.set(false);
        this.toast.error(extractApiError(err, 'Không thực hiện được thao tác.').message);
        this.load();
      },
    });
  }
}
