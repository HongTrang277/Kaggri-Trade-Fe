import { HttpClient } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { environment } from '../../../../../environments/environment';
import { ApiResponse } from '../../../../core/models/api-response.model';
import { extractApiError } from '../../../buyer/utils/debt-labels';

interface PolicyFields {
  receiptDepositMinBps: number | null;
  partialCreditEnabled: boolean | null;
  partialMinUpfrontBps: number | null;
  partialMaxTermDays: number | null;
  fullCreditEnabled: boolean | null;
  fullMaxTermDays: number | null;
}

interface StorePolicy extends PolicyFields {
  versionNo: number;
}

interface ProductPolicy {
  storePolicy: StorePolicy;
  productPolicy: StorePolicy & { inheritanceMode: 'INHERIT' | 'OVERRIDE' };
}

@Component({
  selector: 'app-vendor-payment-policy',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './payment-policy.component.html',
})
export class VendorPaymentPolicyComponent implements OnInit {
  private readonly http = inject(HttpClient);
  readonly productId = inject(ActivatedRoute).snapshot.paramMap.get('id');
  private readonly endpoint = this.productId
    ? `${environment.apiUrl}/vendor/products/${this.productId}/payment-policy`
    : `${environment.apiUrl}/vendor/payment-policy`;
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly saved = signal(false);
  store: StorePolicy | null = null;
  inheritanceMode: 'INHERIT' | 'OVERRIDE' = 'INHERIT';
  version = 0;
  depositPercent: number | null = null;
  partialEnabled = false;
  partialPercent: number | null = null;
  partialDays: number | null = null;
  fullEnabled = false;
  fullDays: number | null = null;

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.http.get<ApiResponse<StorePolicy | ProductPolicy>>(this.endpoint).subscribe({
      next: ({ data }) => {
        this.apply(data);
        this.loading.set(false);
      },
      error: (error) => {
        this.error.set(extractApiError(error, 'Không thể tải chính sách thanh toán.').message);
        this.loading.set(false);
      },
    });
  }

  save(): void {
    if (this.saving()) return;
    const inherited = this.productId && this.inheritanceMode === 'INHERIT';
    const payload = {
      expectedVersion: this.version,
      ...(this.productId ? { inheritanceMode: this.inheritanceMode } : {}),
      ...(!inherited ? {
        receiptDepositMinBps: Math.round(Number(this.depositPercent) * 100),
        partialCreditEnabled: this.partialEnabled,
        ...(this.partialEnabled ? {
          partialMinUpfrontBps: Math.round(Number(this.partialPercent) * 100),
          partialMaxTermDays: this.partialDays,
        } : {}),
        fullCreditEnabled: this.fullEnabled,
        ...(this.fullEnabled ? { fullMaxTermDays: this.fullDays } : {}),
      } : {}),
    };
    this.saving.set(true);
    this.saved.set(false);
    this.error.set('');
    this.http.put<ApiResponse<StorePolicy | ProductPolicy>>(this.endpoint, payload).subscribe({
      next: ({ data }) => {
        this.apply(data);
        this.saved.set(true);
        this.saving.set(false);
      },
      error: (error) => {
        this.error.set(extractApiError(error, 'Không thể lưu chính sách thanh toán.').message);
        this.saving.set(false);
      },
    });
  }

  private apply(data: StorePolicy | ProductPolicy): void {
    const product = 'productPolicy' in data ? data.productPolicy : null;
    const store = 'storePolicy' in data ? data.storePolicy : data;
    this.store = store;
    this.inheritanceMode = product?.inheritanceMode ?? 'INHERIT';
    this.version = product?.versionNo ?? store.versionNo;
    this.depositPercent = (product?.receiptDepositMinBps ?? store.receiptDepositMinBps ?? 0) / 100;
    this.partialEnabled = (product?.partialCreditEnabled ?? store.partialCreditEnabled) === true && store.partialCreditEnabled === true;
    this.partialPercent = (product?.partialMinUpfrontBps ?? store.partialMinUpfrontBps ?? 0) / 100;
    this.partialDays = product?.partialMaxTermDays ?? store.partialMaxTermDays;
    this.fullEnabled = (product?.fullCreditEnabled ?? store.fullCreditEnabled) === true && store.fullCreditEnabled === true;
    this.fullDays = product?.fullMaxTermDays ?? store.fullMaxTermDays;
  }
}
