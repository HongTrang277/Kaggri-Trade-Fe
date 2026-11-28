import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule, Router } from '@angular/router';
import { CartService } from '../../services/cart.service';
import { PricePipe, NumberDotPipe } from '../../../../shared/pipes/price.pipe';
import { SaleUnitPipe, formatSaleUnit } from '../../../../shared/pipes/sale-unit.pipe';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { AuthService } from '../../../../core/auth/auth.service';

@Component({
  selector: 'app-cart',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, PricePipe, NumberDotPipe, SaleUnitPipe],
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

  onQuantityChange(itemId: string, rawVal: any): void {
    const val = Number(rawVal);
    if (isNaN(val) || val <= 0) {
      this.notification.warning('Số lượng phải lớn hơn 0.', 'Số lượng không hợp lệ');
      this.cartService.loadCart();
      return;
    }
    this.cartService.updateQuantity(itemId, val);
  }

  getIssueMessage(issue: string, item: any): string {
    const unitLabel = formatSaleUnit(item.saleUnit);
    switch (issue) {
      case 'MINIMUM_ORDER_QUANTITY_NOT_MET':
        return `Chưa đạt số lượng đặt hàng tối thiểu (MOQ: ${item.minimumOrderQuantity} ${unitLabel})`;
      case 'INSUFFICIENT_STOCK_AND_PREORDER_DISABLED':
        return `Tồn kho không đủ (chỉ còn ${item.availableQuantity} ${unitLabel}) và sản phẩm không hỗ trợ đặt trước`;
      case 'INVALID_UNIT_PRECISION':
        return `Số lượng chưa đúng quy cách đơn vị bán (${unitLabel} yêu cầu số lượng nguyên hoặc tối đa 3 số thập phân đối với kg)`;
      case 'VENDOR_NOT_ELIGIBLE':
        return 'Nhà cung cấp hiện chưa đủ điều kiện mở bán';
      case 'PRODUCT_NOT_AVAILABLE':
        return 'Sản phẩm hiện không còn khả dụng trên sàn';
      case 'CATEGORY_INACTIVE':
        return 'Danh mục của sản phẩm này đã tạm ngưng';
      default:
        return issue;
    }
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
