import { Component, inject, signal, computed, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute, RouterModule } from '@angular/router';
import { VendorDataService } from '../../services/vendor-data.service';
import { VendorOrder, VendorOrderStatus } from '../../models/vendor.model';
import { BuyerOrder, SubOrderStatus } from '../../../../shared/models/order.model';
import { PricePipe, NumberDotPipe } from '../../../../shared/pipes/price.pipe';
import { OrderProgressStepperComponent } from '../../../buyer/components/order-progress-stepper/order-progress-stepper.component';

export type VendorOrderFilter = 'all' | 'pending_confirmation' | 'confirmed' | 'preparing' | 'shipped' | 'delivered' | 'rejected';

@Component({
  selector: 'app-vendor-orders',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, PricePipe, NumberDotPipe, OrderProgressStepperComponent],
  templateUrl: './orders.component.html',
  styleUrl: './orders.component.scss'
})
export class VendorOrdersComponent implements OnInit {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly vendorData = inject(VendorDataService);

  // Selected order for detail view (null means viewing the orders table)
  selectedOrder = signal<VendorOrder | null>(null);

  // Filter & Search
  selectedStatus = signal<VendorOrderFilter>('all');
  searchQuery = signal<string>('');

  // Active Tab in Detail View
  activeDetailTab = signal<'overview' | 'items' | 'buyer' | 'timeline'>('overview');

  // Modal Confirm Preorder (Module 5)
  confirmModalOpen = signal(false);
  estimatedReadyAtInput = signal(new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0]);
  vendorNoteInput = signal('');

  // Modal Reject Order
  rejectModalOpen = signal(false);
  rejectReasonText = signal('');

  // Modal Ship Order
  shipModalOpen = signal(false);
  trackingCodeInput = signal('TRK-LD-2026-991');

  // Pending count for quick action banner
  readonly pendingCount = computed(() => 
    this.vendorData.orders().filter(o => o.status === 'pending_confirmation').length
  );

  // Filtered orders list
  readonly filteredOrders = computed(() => {
    let list = this.vendorData.orders();
    const st = this.selectedStatus();
    const q = this.searchQuery().toLowerCase().trim();

    if (st !== 'all') {
      list = list.filter(o => o.status === st);
    }

    if (q) {
      list = list.filter(o => 
        o.id.toLowerCase().includes(q) || 
        o.buyerCompany.toLowerCase().includes(q) ||
        o.buyerName.toLowerCase().includes(q) ||
        (o.items || []).some(i => i.productName.toLowerCase().includes(q) || i.sku.toLowerCase().includes(q))
      );
    }

    return list;
  });

  // Adapted BuyerOrder format for the imported OrderProgressStepperComponent
  readonly buyerOrderView = computed<BuyerOrder | null>(() => {
    const ord = this.selectedOrder();
    if (!ord) return null;

    const statusMap: Record<VendorOrderStatus, SubOrderStatus> = {
      'pending_confirmation': 'pending_confirmation',
      'confirmed': 'confirmed',
      'preparing': 'preparing',
      'shipped': 'shipped',
      'delivered': 'delivered',
      'rejected': 'cancelled'
    };

    return {
      id: ord.id,
      paymentId: 'ESCROW-' + ord.id,
      createdAt: ord.createdAt,
      totalAmount: ord.totalAmount,
      paymentMethod: 'vietqr',
      paymentStatus: 'paid',
      deliveryAddress: {
        companyName: ord.buyerCompany,
        recipientName: ord.buyerName,
        phone: ord.buyerPhone,
        address: ord.deliveryAddress,
        receivingWindow: ord.receivingWindow,
        deliveryNote: ord.deliveryNotes
      },
      invoiceRequested: false,
      subOrders: [
        {
          id: ord.id,
          vendorId: 'VND-001',
          vendorName: 'Trang trại Nông sản Kaggri',
          vendorShortName: 'Trang trại của bạn',
          vendorAvatarCode: 'TT',
          status: statusMap[ord.status] || 'pending_confirmation',
          statusLabel: ord.statusLabel,
          statusBadgeClass: ord.statusBadgeClass,
          items: (ord.items || []).map(i => ({
            productName: i.productName,
            sku: i.sku,
            unit: i.unit,
            quantity: i.quantity,
            unitPrice: i.unitPrice,
            amount: i.amount,
            image: i.image
          })),
          subtotal: ord.subtotal,
          shippingFee: ord.shippingFee,
          totalAmount: ord.totalAmount,
          trackingCode: ord.trackingCode || 'TRK-LD-2026-991',
          estimatedDelivery: ord.receivingWindow,
          deliveredAt: ord.status === 'delivered' ? 'Hôm nay' : undefined,
          rejectionReason: ord.rejectionReason ?? undefined,
          notes: ord.deliveryNotes
        }
      ]
    };
  });

  ngOnInit(): void {
    // Tải đơn hàng thật từ Backend (Module 5)
    this.vendorData.fetchOrdersFromBackend();

    this.route.queryParams.subscribe(params => {
      const id = params['id'];
      if (id) {
        const found = this.vendorData.orders().find(o => o.id === id);
        if (found) {
          this.selectedOrder.set(found);
        }
      }
    });
  }

  selectOrder(order: VendorOrder): void {
    this.selectedOrder.set(order);
    this.activeDetailTab.set('overview');
    this.router.navigate([], { queryParams: { id: order.id }, queryParamsHandling: 'merge' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  backToList(): void {
    this.selectedOrder.set(null);
    this.router.navigate([], { queryParams: { id: null }, queryParamsHandling: 'merge' });
  }

  setFilter(status: VendorOrderFilter): void {
    this.selectedStatus.set(status);
  }

  quickFilterPending(): void {
    this.selectedStatus.set('pending_confirmation');
    const firstPending = this.vendorData.orders().find(o => o.status === 'pending_confirmation');
    if (firstPending) {
      this.selectOrder(firstPending);
    }
  }

  // Status badge matching Buyer orders design system
  getOrderStatusInfo(order: VendorOrder): { label: string; class: string } {
    switch (order.status) {
      case 'pending_confirmation':
        return { label: 'Chờ xác nhận', class: 'bg-[#fef9c3] text-[#854d0e] border-[#fef08a]' };
      case 'confirmed':
        return { label: 'Đã xác nhận', class: 'bg-[#dcfce7] text-[#166534] border-[#bbf7d0]' };
      case 'preparing':
        return { label: 'Đang chuẩn bị', class: 'bg-[#ccfbf1] text-[#115e59] border-[#99f6e4]' };
      case 'shipped':
        return { label: 'Đã xuất hàng', class: 'bg-[#e0f2fe] text-[#0369a1] border-[#bae6fd]' };
      case 'delivered':
        return { label: 'Đã giao', class: 'bg-[#eaf4ee] text-[#0d623b] border-[#c2e1cd]' };
      case 'rejected':
        return { label: 'Từ chối', class: 'bg-rose-100 text-rose-800 border-rose-200' };
      default:
        return { label: order.statusLabel || 'Đang xử lý', class: 'bg-stone-100 text-stone-700 border-stone-200' };
    }
  }

  getProductSummary(order: VendorOrder): string {
    if (!order.items || order.items.length === 0) return 'Chưa có sản phẩm';
    return order.items.map(i => `${i.quantity} ${i.unit} ${i.productName}`).join(', ');
  }

  getDeliveryDate(order: VendorOrder): string {
    if (order.deliveryDate) return order.deliveryDate;
    if (order.receivingWindow && order.receivingWindow.includes('/')) return order.receivingWindow;
    return order.createdAt ? order.createdAt.split(' ')[0] : '26/09/2026';
  }

  // Modal Confirm Preorder (Module 5)
  openConfirmModal(): void {
    const defaultDate = new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0];
    this.estimatedReadyAtInput.set(defaultDate);
    this.vendorNoteInput.set('');
    this.confirmModalOpen.set(true);
  }

  closeConfirmModal(): void {
    this.confirmModalOpen.set(false);
  }

  submitConfirmPreorder(): void {
    const ord = this.selectedOrder();
    if (!ord) return;

    const estimatedDate = new Date(this.estimatedReadyAtInput()).toISOString();
    this.vendorData.confirmPreorderBackend(
      ord.id,
      {
        estimatedReadyAt: estimatedDate,
        vendorNote: this.vendorNoteInput() || undefined
      },
      () => {
        this.closeConfirmModal();
        const updated = this.vendorData.orders().find(o => o.id === ord.id);
        if (updated) this.selectedOrder.set(updated);
      }
    );

    // Đồng bộ tức thời cục bộ
    this.onConfirmOrder(ord.id);
    this.closeConfirmModal();
  }

  // Confirm order updates reserved stock
  onConfirmOrder(orderId: string): void {
    this.vendorData.confirmOrder(orderId);
    const updated = this.vendorData.orders().find(o => o.id === orderId);
    if (updated) this.selectedOrder.set(updated);
  }

  openRejectModal(): void {
    this.rejectReasonText.set('');
    this.rejectModalOpen.set(true);
  }

  closeRejectModal(): void {
    this.rejectModalOpen.set(false);
  }

  // Reject order with All-or-Nothing rule (Module 5)
  submitReject(): void {
    const ord = this.selectedOrder();
    if (!ord) return;

    const reason = this.rejectReasonText().trim() || 'Hàng tại luống chưa đạt quy cách chất lượng hoặc thiếu hụt tồn';
    this.vendorData.rejectPreorderBackend(
      ord.id,
      { reason },
      () => {
        this.closeRejectModal();
        const updated = this.vendorData.orders().find(o => o.id === ord.id);
        if (updated) this.selectedOrder.set(updated);
      }
    );

    // Đồng bộ cục bộ
    this.vendorData.rejectOrder(ord.id, reason);
    this.rejectModalOpen.set(false);

    const updated = this.vendorData.orders().find(o => o.id === ord.id);
    if (updated) this.selectedOrder.set(updated);
  }

  openShipModal(): void {
    this.shipModalOpen.set(true);
  }

  closeShipModal(): void {
    this.shipModalOpen.set(false);
  }

  submitShip(): void {
    const ord = this.selectedOrder();
    if (!ord) return;

    this.vendorData.updateShippingStatus(ord.id, 'shipped', this.trackingCodeInput());
    this.shipModalOpen.set(false);

    const updated = this.vendorData.orders().find(o => o.id === ord.id);
    if (updated) this.selectedOrder.set(updated);
  }

  // Chuẩn bị hàng (Module 5: chỉ cho phép khi đã PAID 100%)
  onPrepareOrder(orderId: string): void {
    this.vendorData.prepareOrderBackend(orderId, () => {
      const updated = this.vendorData.orders().find(o => o.id === orderId);
      if (updated) this.selectedOrder.set(updated);
    });

    this.vendorData.updateShippingStatus(orderId, 'preparing');
    const updated = this.vendorData.orders().find(o => o.id === orderId);
    if (updated) this.selectedOrder.set(updated);
  }

  // Phân bổ tồn kho thực tế (Module 5 PREORDER khi thu hoạch xong)
  onAllocateStock(orderId: string): void {
    this.vendorData.allocateStockBackend(orderId, () => {
      const updated = this.vendorData.orders().find(o => o.id === orderId);
      if (updated) this.selectedOrder.set(updated);
    });
  }

  // Sẵn sàng xuất kho (Module 5: READY_TO_SHIP)
  onReadyToShip(orderId: string): void {
    this.vendorData.readyToShipBackend(orderId, () => {
      const updated = this.vendorData.orders().find(o => o.id === orderId);
      if (updated) this.selectedOrder.set(updated);
    });
  }
}
