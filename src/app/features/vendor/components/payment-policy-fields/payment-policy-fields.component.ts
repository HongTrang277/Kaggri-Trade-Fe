import { Component, input } from '@angular/core';
import { ControlContainer, FormsModule, NgForm } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { PaymentPolicyDraft } from '../../../../shared/models/payment-policy.model';

/** Các ô nhập chính sách thanh toán; phải đặt trong một thẻ form của trang dùng nó. */
@Component({
  selector: 'app-payment-policy-fields',
  imports: [FormsModule, RouterLink],
  templateUrl: './payment-policy-fields.component.html',
  viewProviders: [{ provide: ControlContainer, useExisting: NgForm }],
  host: { class: 'block space-y-5' },
})
export class PaymentPolicyFieldsComponent {
  readonly policy = input.required<PaymentPolicyDraft>();
  readonly heading = input('Chế độ áp dụng cho sản phẩm');
  readonly disabled = input(false);
}
