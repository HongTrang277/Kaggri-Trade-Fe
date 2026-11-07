import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule, Router } from '@angular/router';
import { CartService } from '../../services/cart.service';
import { PricePipe, NumberDotPipe } from '../../../../shared/pipes/price.pipe';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { AuthService } from '../../../../core/auth/auth.service';

@Component({
  selector: 'app-cart',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, PricePipe, NumberDotPipe],
  templateUrl: './cart.component.html',
  styleUrl: './cart.component.scss'
})
export class CartComponent {
  readonly cartService = inject(CartService);
  private readonly router = inject(Router);
  private readonly notification = inject(ToastService);
  readonly auth = inject(AuthService);

  lastRefreshedAt = signal<string>('Vừa xong');

  refreshStock(): void {
    const now = new Date();
    const timeStr = now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    this.cartService.loadCart();
    this.lastRefreshedAt.set(timeStr);
    this.notification.success(
      `Đã đối chiếu tồn kho và bậc giá từ server lúc ${timeStr}.`,
      'Làm mới giỏ hàng'
    );
  }

  proceedToCheckout(): void {
    if (this.cartService.items().length === 0) {
      this.notification.warning('Giỏ hàng của bạn đang trống. Vui lòng chọn sản phẩm.', 'Giỏ hàng trống');
      return;
    }

    const selectedIds = this.cartService.getSelectedCartItemIds();
    if (selectedIds.length === 0) {
      this.notification.warning('Vui lòng chọn ít nhất 1 sản phẩm để tạo báo giá thanh toán.', 'Chưa chọn sản phẩm');
      return;
    }

    // Check if any selected item is invalid
    const selectedItems = this.cartService.items().filter(i => selectedIds.includes(i.id));
    const invalidItems = selectedItems.filter(i => !i.isValidForCheckout);
    if (invalidItems.length > 0) {
      this.notification.error(
        `Có ${invalidItems.length} sản phẩm được chọn chưa đáp ứng điều kiện đặt hàng (MOQ hoặc tồn kho). Vui lòng kiểm tra lại cảnh báo màu đỏ.`,
        'Chưa hợp lệ'
      );
      return;
    }

    this.router.navigate(['/buyer/checkout']);
  }
}
