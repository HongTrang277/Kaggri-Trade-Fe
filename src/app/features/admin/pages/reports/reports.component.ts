import { Component, OnInit, PLATFORM_ID, inject, signal, computed } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DebtApiService } from '../../../../core/services/debt-api.service';
import { AdminAuthService } from '../../services/admin-auth.service';
import { AdminDebtSummary, AgingReport } from '../../../../shared/models/debt.model';
import { PricePipe } from '../../../../shared/pipes/price.pipe';
import { AdminForbiddenComponent } from '../../components/forbidden/forbidden.component';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { formatFinanceDateTime, handleFinanceApiError } from '../../utils/admin-finance.utils';

@Component({
  selector: 'app-admin-reports',
  standalone: true,
  imports: [CommonModule, FormsModule, PricePipe, AdminForbiddenComponent],
  templateUrl: './reports.component.html',
  styleUrl: './reports.component.scss',
})
export class AdminReportsComponent implements OnInit {
  private readonly debtApi = inject(DebtApiService);
  readonly auth = inject(AdminAuthService);
  private readonly toast = inject(ToastService);
  private readonly platformId = inject(PLATFORM_ID);

  readonly canAccess = computed(() => this.auth.canAccessModule('reports'));

  summary = signal<AdminDebtSummary | null>(null);
  arAging = signal<AgingReport | null>(null);
  apAging = signal<AgingReport | null>(null);
  loading = signal(false);

  // CSV Export filters
  exportType = signal<'AR' | 'AP'>('AR');
  exportFrom = signal('');
  exportTo = signal('');
  exporting = signal(false);

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.loadReportData();
  }

  loadReportData(): void {
    this.loading.set(true);
    this.debtApi.getAdminDebtsSummary().subscribe({
      next: (res) => {
        this.summary.set(res);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        handleFinanceApiError(err, this.toast, 'Không thể tải báo cáo tổng hợp công nợ.');
      },
    });

    this.debtApi.getAdminDebtAging('AR').subscribe({
      next: (res) => this.arAging.set(res),
      error: () => {},
    });

    this.debtApi.getAdminDebtAging('AP').subscribe({
      next: (res) => this.apAging.set(res),
      error: () => {},
    });
  }

  exportCsv(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.exporting.set(true);
    const type = this.exportType();
    this.debtApi
      .downloadAdminDebtsExport(type, {
        from: this.exportFrom() || undefined,
        to: this.exportTo() || undefined,
      })
      .subscribe({
        next: (blob) => {
          this.exporting.set(false);
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          const reportName = type === 'AR' ? 'khoan-phai-thu' : 'khoan-phai-tra';
          a.download = `kaggri-${reportName}-${new Date().toISOString().slice(0, 10)}.csv`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
          this.toast.success('Đã tải xuống báo cáo công nợ.');
        },
        error: (err) => {
          this.exporting.set(false);
          handleFinanceApiError(err, this.toast, 'Không thể xuất tệp CSV công nợ.');
        },
      });
  }

  bucketPercent(amount: number, total: number): number {
    if (!total || total <= 0) return 0;
    return Math.min(100, Math.round((amount / total) * 100));
  }

  formatDateTime(v?: string | null): string {
    return formatFinanceDateTime(v);
  }
}
