import { Component, OnInit, PLATFORM_ID, inject, signal, computed } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { RouterModule } from '@angular/router';
import { DebtApiService } from '../../../../core/services/debt-api.service';
import { AdminAuthService } from '../../services/admin-auth.service';
import { AdminDebtSummary, AgingReport } from '../../../../shared/models/debt.model';
import { PricePipe } from '../../../../shared/pipes/price.pipe';
import { formatDebtMessage } from '../../../buyer/utils/debt-labels';
import { AdminForbiddenComponent } from '../../components/forbidden/forbidden.component';
import { formatFinanceDateTime } from '../../utils/admin-finance.utils';

@Component({
  selector: 'app-admin-finance-dashboard',
  standalone: true,
  imports: [CommonModule, RouterModule, PricePipe, AdminForbiddenComponent],
  templateUrl: './finance-dashboard.component.html',
})
export class AdminFinanceDashboardComponent implements OnInit {
  private readonly debtApi = inject(DebtApiService);
  private readonly auth = inject(AdminAuthService);
  private readonly platformId = inject(PLATFORM_ID);

  readonly canAccess = computed(() => this.auth.canAccessModule('finance'));

  summary = signal<AdminDebtSummary | null>(null);
  arAging = signal<AgingReport | null>(null);
  apAging = signal<AgingReport | null>(null);
  loading = signal(false);
  error = signal<string | null>(null);

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.loadAll();
  }

  loadAll(): void {
    this.loading.set(true);
    this.error.set(null);

    this.debtApi.getAdminDebtsSummary().subscribe({
      next: (res) => {
        this.summary.set(res);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(formatDebtMessage(err?.error?.message, 'Không thể tải tổng quan công nợ.'));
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

  bucketPercent(amount: number, total: number): number {
    if (!total || total <= 0) return 0;
    return Math.min(100, Math.round((amount / total) * 100));
  }

  formatDateTime(v?: string | null): string {
    return formatFinanceDateTime(v);
  }
}
