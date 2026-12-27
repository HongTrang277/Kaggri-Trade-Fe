import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { VendorApiService } from '../../../../core/services/vendor-api.service';
import { extractApiError } from '../../../buyer/utils/debt-labels';
import { PaymentPolicyFieldsComponent } from '../../components/payment-policy-fields/payment-policy-fields.component';
import { PaymentPolicyDraft } from '../../../../shared/models/payment-policy.model';

@Component({
  selector: 'app-vendor-payment-policy',
  standalone: true,
  imports: [FormsModule, RouterLink, PaymentPolicyFieldsComponent],
  templateUrl: './payment-policy.component.html',
})
export class VendorPaymentPolicyComponent implements OnInit {
  private readonly api = inject(VendorApiService);
  readonly productId = inject(ActivatedRoute).snapshot.paramMap.get('id');
  readonly policy = new PaymentPolicyDraft(!!this.productId);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly saved = signal(false);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.api.getPaymentPolicy(this.productId).subscribe({
      next: (data) => {
        this.policy.apply(data);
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
    this.saving.set(true);
    this.saved.set(false);
    this.error.set('');
    this.api.savePaymentPolicy(this.productId, this.policy.payload()).subscribe({
      next: (data) => {
        this.policy.apply(data);
        this.saved.set(true);
        this.saving.set(false);
      },
      error: (error) => {
        this.error.set(extractApiError(error, 'Không thể lưu chính sách thanh toán.').message);
        this.saving.set(false);
      },
    });
  }
}
