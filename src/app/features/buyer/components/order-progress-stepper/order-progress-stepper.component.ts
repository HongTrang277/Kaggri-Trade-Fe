import { Component, Input, signal, computed, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { BuyerOrder } from '../../../../shared/models/order.model';

export interface ProgressStepInfo {
  index: number;
  label: string;
  shortDesc: string;
  fullDesc: string;
  role: string;
  status: 'completed' | 'current' | 'upcoming';
  timestamp?: string;
  badge?: string;
}

export interface TimelineEvent {
  time?: string;
  title: string;
  detail: string;
  type: 'order' | 'payment' | 'vendor' | 'prep' | 'logistics' | 'delivery';
  location?: string;
}

@Component({
  selector: 'app-order-progress-stepper',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './order-progress-stepper.component.html',
  styleUrl: './order-progress-stepper.component.scss'
})
export class OrderProgressStepperComponent implements OnChanges {
  @Input({ required: true }) order!: BuyerOrder;

  // Selected step for detailed review (defaults to current step)
  inspectedStepIndex = signal<number>(1);

  // Toggle timeline log view
  showTimelineLog = signal<boolean>(true);

  // Step definitions
  readonly stepMeta = [
    {
      index: 1,
      label: 'Xác nhận đơn',
      shortDesc: 'Đơn mua được tạo',
      fullDesc: 'Đơn hàng được khởi tạo thành công trên hệ thống Kaggri-Trade, danh mục sản phẩm và khối lượng sỉ đã được ghi nhận.',
      role: 'Hệ thống Kaggri'
    },
    {
      index: 2,
      label: 'Thanh toán',
      shortDesc: 'Xác nhận thanh toán',
      fullDesc: 'Khoản tiền cần trả được xác định theo phương thức thanh toán đã chọn cho đơn hàng.',
      role: 'Người mua'
    },
    {
      index: 3,
      label: 'Nhà cung cấp xác nhận',
      shortDesc: 'Cam kết nguồn hàng',
      fullDesc: 'Nhà cung cấp kiểm tra nguồn hàng và xác nhận có thể cung ứng đơn.',
      role: 'Nhà cung cấp'
    },
    {
      index: 4,
      label: 'Chuẩn bị hàng',
      shortDesc: 'Chuẩn bị & đóng gói',
      fullDesc: 'Nhà cung cấp chuẩn bị và đóng gói hàng theo đơn đã xác nhận.',
      role: 'Nhà cung cấp'
    },
    {
      index: 5,
      label: 'Vận chuyển',
      shortDesc: 'Đang giao hàng',
      fullDesc: 'Nhà cung cấp đã bàn giao hàng cho đơn vị vận chuyển để giao đến người mua.',
      role: 'Đơn vị vận chuyển'
    },
    {
      index: 6,
      label: 'Hoàn tất',
      shortDesc: 'Xác nhận đã nhận hàng',
      fullDesc: 'Người mua kiểm tra số lượng và chất lượng hàng rồi xác nhận đã nhận.',
      role: 'Người mua'
    }
  ];

  // Compute current active step (1 to 6) based on order data
  currentStepIndex = computed(() => {
    if (!this.order) return 1;

    // Check payment status first
    if (this.order.paymentStatus === 'pending') {
      return 2; // Step 2 is active waiting for payment
    }

    if (!this.order.subOrders || this.order.subOrders.length === 0) {
      return 2;
    }

    const statuses = this.order.subOrders.map(s => s.status);

    // If all completed or delivered
    if (statuses.every(s => s === 'completed' || s === 'delivered')) {
      return 6; // Step 6: Completed
    }

    // If any shipped
    if (statuses.some(s => s === 'shipped')) {
      return 5; // Step 5: Shipping
    }

    // If any preparing
    if (statuses.some(s => s === 'preparing')) {
      return 4; // Step 4: Preparing
    }

    // If all confirmed
    if (statuses.every(s => s === 'confirmed') || statuses.some(s => s === 'confirmed')) {
      return 3; // Step 3: NCC confirmed
    }

    // If awaiting confirmation
    if (statuses.every(s => s === 'pending_confirmation')) {
      return 3;
    }

    return 2;
  });

  // Calculate detailed status for all 6 steps
  steps = computed<ProgressStepInfo[]>(() => {
    const active = this.currentStepIndex();
    const ord = this.order;

    return this.stepMeta.map(meta => {
      let status: 'completed' | 'current' | 'upcoming' = 'upcoming';
      let timestamp: string | undefined = undefined;
      let badge: string | undefined = undefined;

      if (meta.index < active) {
        status = 'completed';
        if (meta.index === 1) timestamp = ord.createdAt;
        if (meta.index === 2 && ord.paymentStatus === 'paid' && ord.paymentId) timestamp = 'Đã ghi nhận khoản thanh toán';
        if (meta.index === 3) timestamp = 'Đã xác nhận nguồn hàng';
        if (meta.index === 4) timestamp = 'Đã đóng gói';
        if (meta.index === 5) timestamp = 'Đã bàn giao vận chuyển';
      } else if (meta.index === active) {
        status = 'current';
        badge = 'Đang xử lý';
        if (meta.index === 2) timestamp = 'Chờ xác nhận thanh toán';
        if (meta.index === 3) timestamp = 'Chờ nhà cung cấp xác nhận';
        if (meta.index === 4) timestamp = 'Đang chuẩn bị hàng';
        if (meta.index === 5) timestamp = 'Đang trên đường giao';
        if (meta.index === 6) timestamp = 'Kiểm nhận tại kho';
      } else {
        status = 'upcoming';
        badge = 'Dự kiến tiếp theo';
      }

      return {
        ...meta,
        status,
        timestamp,
        badge
      };
    });
  });

  // Details of the currently inspected step
  currentInspectedStep = computed<ProgressStepInfo>(() => {
    const list = this.steps();
    const target = list.find(s => s.index === this.inspectedStepIndex());
    return target || list[0];
  });

  // Timeline events generated specifically for this order
  timelineEvents = computed<TimelineEvent[]>(() => {
    const step = this.currentStepIndex();
    const ord = this.order;
    const events: TimelineEvent[] = [];

    // Step 1: Đặt đơn
    events.push({
      time: ord.createdAt,
      title: 'Khởi tạo đơn đặt mua sỉ thành công',
      detail: `Mã đơn mua #${ord.id} gồm ${ord.subOrders.length} nhà vườn liên kết, tổng giá trị ${ord.totalAmount.toLocaleString('vi-VN')} đ.`,
      type: 'order'
    });

    // Step 2: Thanh toán
    if (ord.paymentStatus === 'paid' && ord.paymentId) {
      events.push({
        title: 'Đã ghi nhận khoản thanh toán',
        detail: `Mã giao dịch ${ord.paymentId}`,
        type: 'payment'
      });
    }

    // Step 3: NCC xác nhận
    if (step >= 3 && ord.subOrders.every(s => s.status !== 'pending_confirmation')) {
      const vendorNames = ord.subOrders.map(s => s.vendorShortName).join(', ');
      events.push({
        title: 'Nhà cung cấp đã xác nhận đơn',
        detail: `${vendorNames} đã xác nhận có thể cung ứng đơn hàng.`,
        type: 'vendor'
      });
    }

    // Step 4: Chuẩn bị hàng
    if (step >= 4) {
      events.push({
        title: 'Chuẩn bị và đóng gói hàng',
        detail: 'Nhà cung cấp chuẩn bị hàng theo đơn đã xác nhận.',
        type: 'prep'
      });
    }

    // Step 5: Vận chuyển
    if (step >= 5) {
      const trackingCode = ord.subOrders[0]?.trackingCode;
      events.push({
        title: 'Đã bàn giao cho đơn vị vận chuyển',
        detail: trackingCode ? `Mã vận đơn ${trackingCode}.` : 'Nhà cung cấp chưa nhập mã vận đơn.',
        type: 'logistics'
      });
    }

    // Step 6: Hoàn tất
    if (step >= 6) {
      events.push({
        title: 'Đã giao hàng',
        detail: 'Hàng đã được giao đến địa điểm nhận.',
        type: 'delivery',
        location: ord.deliveryAddress.companyName
      });
    }

    return events.reverse(); // Newest first
  });

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['order']) {
      // Auto focus on the current step when order changes
      this.inspectedStepIndex.set(this.currentStepIndex());
    }
  }

  selectStep(stepIndex: number): void {
    this.inspectedStepIndex.set(stepIndex);
  }

  jumpToCurrentStep(): void {
    this.inspectedStepIndex.set(this.currentStepIndex());
  }

  getStepStatusColor(status: 'completed' | 'current' | 'upcoming'): string {
    switch (status) {
      case 'completed': return 'bg-[#0d623b] text-white border-[#0d623b]';
      case 'current': return 'bg-[#0d623b] text-white ring-4 ring-emerald-100 ring-offset-2 border-[#0d623b] shadow-md';
      case 'upcoming': return 'bg-stone-100 text-stone-400 border-stone-200';
    }
  }

  getStepStatusLabel(status: 'completed' | 'current' | 'upcoming'): string {
    switch (status) {
      case 'completed': return 'Đã xong';
      case 'current': return 'Đang xử lý';
      case 'upcoming': return 'Sắp tới';
    }
  }
}
