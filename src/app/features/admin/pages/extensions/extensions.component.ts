import { Component, OnInit, PLATFORM_ID, inject, signal, computed } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DebtApiService } from '../../../../core/services/debt-api.service';
import { AdminAuthService } from '../../services/admin-auth.service';
import { ExtensionRequestItem } from '../../../../shared/models/debt.model';
import { PricePipe } from '../../../../shared/pipes/price.pipe';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { AdminForbiddenComponent } from '../../components/forbidden/forbidden.component';
import {
  formatFinanceDate,
  formatFinanceDateTime,
  getStatusBadge,
  handleFinanceApiError,
  toIsoDateInput,
} from '../../utils/admin-finance.utils';

@Component({
  selector: 'app-admin-extensions',
  standalone: true,
  imports: [CommonModule, FormsModule, PricePipe, AdminForbiddenComponent],
  templateUrl: './extensions.component.html',
})
export class AdminExtensionsComponent implements OnInit {
  private readonly debtApi = inject(DebtApiService);
  private readonly auth = inject(AdminAuthService);
  private readonly toast = inject(ToastService);
  private readonly platformId = inject(PLATFORM_ID);

  readonly canAccess = computed(() => this.auth.canAccessModule('finance-extensions'));
  readonly canManage = computed(() => this.auth.canPerformAction('finance-extensions'));

  items = signal<ExtensionRequestItem[]>([]);
  total = signal(0);
  page = signal(1);
  totalPages = signal(1);
  statusFilter = signal('');
  loading = signal(false);

  modalTarget = signal<ExtensionRequestItem | null>(null);
  modalMode = signal<'APPROVE' | 'REJECT'>('APPROVE');
  decisionReason = signal('');
  newDueAtInput = signal('');
  submitting = signal(false);

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.loadList(1);
  }

  loadList(page = 1): void {
    this.page.set(page);
    this.loading.set(true);
    this.debtApi
      .listAdminExtensions({
        status: this.statusFilter() || undefined,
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
          handleFinanceApiError(err, this.toast, 'Không thể tải danh sách yêu cầu gia hạn nợ.');
        },
      });
  }

  openModal(item: ExtensionRequestItem, mode: 'APPROVE' | 'REJECT'): void {
    this.modalTarget.set(item);
    this.modalMode.set(mode);
    this.decisionReason.set('');
    this.newDueAtInput.set(toIsoDateInput(item.requestedDueAt));
  }

  closeModal(): void {
    this.modalTarget.set(null);
  }

  submitDecision(): void {
    const item = this.modalTarget();
    const reason = this.decisionReason().trim();
    if (!item) return;
    if (reason.length < 5) {
      this.toast.warning('Vui lòng nhập lý do duyệt/từ chối (tối thiểu 5 ký tự).');
      return;
    }

    this.submitting.set(true);
    if (this.modalMode() === 'APPROVE') {
      const newDueAt = this.newDueAtInput()
        ? new Date(this.newDueAtInput() + 'T23:59:59.000Z').toISOString()
        : undefined;
      this.debtApi
        .approveAdminExtension(item.id, {
          version: Number(item.version),
          reason,
          newDueAt,
        })
        .subscribe({
          next: () => {
            this.submitting.set(false);
            this.modalTarget.set(null);
            this.toast.success('Đã phê duyệt gia hạn nợ cho người mua.');
            this.loadList(this.page());
          },
          error: (err) => {
            this.submitting.set(false);
            this.modalTarget.set(null);
            handleFinanceApiError(err, this.toast, 'Không thể phê duyệt gia hạn nợ.', () => {
              this.loadList(this.page());
            });
          },
        });
    } else {
      this.debtApi
        .rejectAdminExtension(item.id, {
          version: Number(item.version),
          reason,
        })
        .subscribe({
          next: () => {
            this.submitting.set(false);
            this.modalTarget.set(null);
            this.toast.warning('Đã từ chối yêu cầu gia hạn nợ.');
            this.loadList(this.page());
          },
          error: (err) => {
            this.submitting.set(false);
            this.modalTarget.set(null);
            handleFinanceApiError(err, this.toast, 'Không thể từ chối gia hạn nợ.', () => {
              this.loadList(this.page());
            });
          },
        });
    }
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
