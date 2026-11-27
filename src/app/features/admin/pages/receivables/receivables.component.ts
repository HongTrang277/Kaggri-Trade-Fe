import { Component, OnInit, PLATFORM_ID, inject, signal, computed } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { DebtApiService } from '../../../../core/services/debt-api.service';
import { AdminAuthService } from '../../services/admin-auth.service';
import { ReceivableDetail, ReceivableItem } from '../../../../shared/models/debt.model';
import { PricePipe } from '../../../../shared/pipes/price.pipe';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { describeDebtEntryType, describeDebtReferenceType, formatDebtMessage } from '../../../buyer/utils/debt-labels';
import { AdminForbiddenComponent } from '../../components/forbidden/forbidden.component';
import {
  formatFinanceDate,
  formatFinanceDateTime,
  getFinanceLabel,
  getStatusBadge,
  handleFinanceApiError,
} from '../../utils/admin-finance.utils';

@Component({
  selector: 'app-admin-receivables',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, PricePipe, AdminForbiddenComponent],
  templateUrl: './receivables.component.html',
})
export class AdminReceivablesComponent implements OnInit {
  private readonly debtApi = inject(DebtApiService);
  private readonly auth = inject(AdminAuthService);
  private readonly toast = inject(ToastService);
  private readonly platformId = inject(PLATFORM_ID);
  readonly describeDebtEntryType = describeDebtEntryType;
  readonly describeDebtReferenceType = describeDebtReferenceType;
  readonly formatDebtMessage = formatDebtMessage;
  readonly financeLabel = getFinanceLabel;

  readonly canAccess = computed(() => this.auth.canAccessModule('finance-receivables'));
  readonly canAdjust = computed(() => this.auth.canPerformAction('finance-adjustments'));

  items = signal<ReceivableItem[]>([]);
  total = signal(0);
  page = signal(1);
  totalPages = signal(1);
  loading = signal(false);

  buyerIdFilter = signal('');
  dueStatusFilter = signal('');
  paymentStatusFilter = signal('');
  recordStatusFilter = signal('');

  selectedDetail = signal<ReceivableDetail | null>(null);
  detailLoading = signal(false);

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.loadList(1);
  }

  loadList(page = 1): void {
    this.page.set(page);
    this.loading.set(true);
    this.debtApi
      .listAdminReceivables({
        buyerId: this.buyerIdFilter().trim() || undefined,
        dueStatus: this.dueStatusFilter() || undefined,
        paymentStatus: this.paymentStatusFilter() || undefined,
        status: this.recordStatusFilter() || undefined,
        page,
        limit: 12,
      })
      .subscribe({
        next: (res) => {
          this.items.set(res.items || []);
          this.total.set(res.total || 0);
          this.totalPages.set(res.totalPages || 1);
          this.loading.set(false);
        },
        error: (err) => {
          this.loading.set(false);
          handleFinanceApiError(err, this.toast, 'Không thể tải danh sách khoản phải thu.');
        },
      });
  }

  openDetail(id: string): void {
    this.detailLoading.set(true);
    this.debtApi.getAdminReceivableDetail(id).subscribe({
      next: (detail) => {
        this.selectedDetail.set(detail);
        this.detailLoading.set(false);
      },
      error: (err) => {
        this.detailLoading.set(false);
        handleFinanceApiError(err, this.toast, 'Không thể tải chi tiết khoản phải thu.');
      },
    });
  }

  closeDetail(): void {
    this.selectedDetail.set(null);
  }

  resetFilters(): void {
    this.buyerIdFilter.set('');
    this.dueStatusFilter.set('');
    this.paymentStatusFilter.set('');
    this.recordStatusFilter.set('');
    this.loadList(1);
  }

  statusBadge(s: string) {
    return getStatusBadge(s);
  }

  formatDate(v?: string | null): string {
    return formatFinanceDate(v);
  }

  formatDateTime(v?: string | null): string {
    return formatFinanceDateTime(v);
  }
}
