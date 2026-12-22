import { forkJoin, map } from 'rxjs';
import { Injectable, signal, computed, inject } from '@angular/core';
import {
  VendorProduct,
  VendorOrder,
  VendorOrderStatus,
  InventoryMovement,
  HarvestPlan,
  VendorSubscriptionProposal,
  VendorDisputeCase,
  SettlementPeriod,
  VendorKycProfile
} from '../models/vendor.model';
import { ToastService } from '../../../shared/components/toast/toast.service';
import { StorageService } from '../../../core/services/storage.service';
import { VendorApiService } from '../../../core/services/vendor-api.service';
import { OrderApiService } from '../../../core/services/order-api.service';
import { environment } from '../../../../environments/environment';
import { extractApiError } from '../../buyer/utils/debt-labels';

@Injectable({
  providedIn: 'root'
})
export class VendorDataService {
  private readonly notification = inject(ToastService);
  private readonly storage = inject(StorageService);
  private readonly vendorApi = inject(VendorApiService);

  private readonly orderApi = inject(OrderApiService);

  private readonly STORAGE_PRODUCTS = 'kaggri_vendor_products';
  private readonly STORAGE_ORDERS = 'kaggri_vendor_orders';
  private readonly STORAGE_MOVEMENTS = 'kaggri_vendor_movements';
  private readonly STORAGE_HARVESTS = 'kaggri_vendor_harvests';
  private readonly STORAGE_SUBSCRIPTIONS = 'kaggri_vendor_subscriptions';
  private readonly STORAGE_DISPUTES = 'kaggri_vendor_disputes';
  private readonly STORAGE_KYC = 'kaggri_vendor_kyc';

  // Signals
  readonly products = signal<VendorProduct[]>([]);
  readonly orders = signal<VendorOrder[]>([]);
  readonly inventoryMovements = signal<InventoryMovement[]>([]);
  readonly harvestPlans = signal<HarvestPlan[]>(this.loadInitialHarvestPlans());
  readonly subscriptions = signal<VendorSubscriptionProposal[]>(this.loadInitialSubscriptions());
  readonly disputes = signal<VendorDisputeCase[]>(this.loadInitialDisputes());
  readonly settlement = signal<SettlementPeriod>(this.loadInitialSettlement());
  readonly kycProfile = signal<VendorKycProfile>(this.loadInitialKyc());

  // Dynamic Pending Actions for Dashboard (Fix VND-09 & VND-11)
  readonly pendingOrdersCount = computed(() => {
    return this.orders().filter(o => o.status === 'pending_confirmation').length;
  });

  readonly pendingDisputesCount = computed(() => {
    return this.disputes().filter(d => d.status === 'pending_vendor').length;
  });

  readonly totalPendingTasksCount = computed(() => {
    return this.pendingOrdersCount() + this.pendingDisputesCount();
  });

  // Low stock products warning (Fix VND-10: Only active products, ignores hidden products with 0kg)
  readonly lowStockProducts = computed(() => {
    return this.products().filter(p => p.status === 'active' && p.availableQty <= 200);
  });

  // Dynamic next tasks list for Dashboard (Fix VND-09)
  readonly dynamicNextTasks = computed(() => {
    const tasks: { id: string; title: string; desc: string; type: 'order' | 'dispute'; link: string; badge: string }[] = [];

    // Pending orders
    this.orders()
      .filter(o => o.status === 'pending_confirmation')
      .forEach(o => {
        tasks.push({
          id: o.id,
          title: `Xác nhận đơn hàng ${o.id}`,
          desc: `${o.buyerCompany} đặt ${o.items.map(i => `${i.quantity} ${i.unit} ${i.productName}`).join(', ')} • Hạn: ${o.confirmationDeadline}`,
          type: 'order',
          link: '/vendor/orders',
          badge: 'Khẩn cấp'
        });
      });

    // Pending disputes
    this.disputes()
      .filter(d => d.status === 'pending_vendor')
      .forEach(d => {
        tasks.push({
          id: d.id,
          title: `Phản hồi khiếu nại ${d.id}`,
          desc: `${d.buyerCompany} báo ${d.affectedQty} ${d.unit} ${d.productName} ${d.issueDescription} • Hạn phản hồi: ${d.responseDeadline}`,
          type: 'dispute',
          link: '/vendor/disputes',
          badge: 'Cần giải quyết'
        });
      });

    return tasks;
  });

  // --- Initial Data Loaders ---

  private loadInitialHarvestPlans(): HarvestPlan[] {
    const saved = this.storage.getItem<HarvestPlan[]>(this.STORAGE_HARVESTS);
    if (saved && saved.length > 0) return saved;

    return [
      {
        id: 'HP-01',
        productId: 'SP-101',
        productName: 'Bắp cải sạch Đà Lạt VietGAP',
        harvestDate: '05/11/2026',
        expectedQty: 2500,
        unit: 'kg',
        confidence: 'high',
        confidenceLabel: 'Độ chắc chắn cao (Đã vào độ cuộn chặt)',
        alreadyCommittedQty: 1000,
        availableForPreorder: 1500,
        notes: 'Luống B1-B8 trang trại Lạc Dương đạt tiêu chuẩn thu hoạch'
      },
      {
        id: 'HP-02',
        productId: 'SP-103',
        productName: 'Cà chua bi đỏ Lạc Dương',
        harvestDate: '08/11/2026',
        expectedQty: 800,
        unit: 'kg',
        confidence: 'medium',
        confidenceLabel: 'Đang theo dõi độ chín (Trung bình)',
        alreadyCommittedQty: 300,
        availableForPreorder: 500,
        notes: 'Dự kiến đỏ 80% đúng ngày giao'
      }
    ];
  }

  private loadInitialSubscriptions(): VendorSubscriptionProposal[] {
    const saved = this.storage.getItem<VendorSubscriptionProposal[]>(this.STORAGE_SUBSCRIPTIONS);
    if (saved && saved.length > 0) return saved;

    return [
      {
        id: 'DK-032',
        buyerCompany: 'HTX Bách Hóa Xanh',
        buyerContact: 'Nguyễn Minh Anh • 090 123 4567',
        productName: 'Bắp cải sạch Đà Lạt VietGAP',
        frequency: 'Thứ 2 & Thứ 5 hàng tuần',
        quantityPerDelivery: 300,
        unit: 'kg',
        unitPrice: 16800,
        deliveryWindow: '04:00 - 06:00 sáng',
        startDate: '01/11/2026',
        endDate: '31/01/2027', // Fix VND-16: Có ngày kết thúc rõ ràng
        responseDeadline: 'Còn 3 ngày (Hạn: 02/11/2026)', // Fix VND-16
        status: 'pending'
      }
    ];
  }

  private loadInitialDisputes(): VendorDisputeCase[] {
    const saved = this.storage.getItem<VendorDisputeCase[]>(this.STORAGE_DISPUTES);
    if (saved && saved.length > 0) return saved;

    return [
      {
        id: 'DISP-20260915-01',
        orderId: 'PO-20260912-7102',
        subOrderId: 'VO-2041',
        buyerCompany: 'Chuỗi Bếp Ăn Công Nghiệp Sài Gòn',
        productName: 'Cà chua bi đỏ Lạc Dương',
        affectedQty: 8,
        unit: 'kg',
        issueDescription: '8 kg cà chua bị dập nát do va đập lớp đáy thùng',
        requestedSolution: 'Hoàn tiền phần hư hỏng (256.000 ₫)',
        claimAmount: 256000,
        responseDeadline: 'Trước 17:00 hôm nay (Còn 4 giờ)', // Fix VND-17
        proofImages: [
          'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=400&q=80'
        ], // Fix VND-17: Ảnh thật xem được
        status: 'pending_vendor',
        statusLabel: 'Chờ Người bán phản hồi',
        createdAt: '30/10/2026 09:00'
      }
    ];
  }

  private loadInitialSettlement(): SettlementPeriod {
    return {
      periodId: 'Kỳ Đối Soát Tháng 10/2026 (16/10 - 31/10)',
      periodType: 'bi-weekly',
      totalGrossSales: 25600000,
      platformFeeRate: 0.05, // 5% chuẩn hóa (Fix VND-18)
      platformFeeAmount: 1280000,
      escrowReserveRate: 0.05, // 5% dự phòng rủi ro nông sản
      escrowReserveAmount: 1280000,
      resolvedDisputeDeductions: 0, // Sẽ tự động tăng khi chấp nhận bồi hoàn (Fix VND-17)
      netPayoutAmount: 23040000,
      status: 'pending_approval',
      statusLabel: 'Đang kết chuyển số dư',
      payoutDueDate: '05/11/2026'
    };
  }

  private loadInitialKyc(): VendorKycProfile {
    const saved = this.storage.getItem<VendorKycProfile>(this.STORAGE_KYC);
    if (saved) return saved;

    return {
      businessType: 'household',
      farmDisplayName: 'HTX Nông Nghiệp Công Nghệ Cao Lạc Dương',
      legalName: 'Hộ Kinh Doanh Trang Trại Lạc Dương Xanh',
      registrationNo: '42A8019928',
      taxCode: '5801452291',
      representativeName: 'Nguyễn Văn Nông',
      representativeIdCard: '049088019284',
      province: 'Lâm Đồng',
      address: 'Thôn Đạ Nghịt, Xã Lát, Huyện Lạc Dương, Tỉnh Lâm Đồng',
      contactPerson: 'Nguyễn Văn Nông (Chủ hộ kinh doanh)', // Fix VND-27
      contactPhone: '091 889 2233',
      contactEmail: 'vendor@lacduongfarm.vn',
      certDocumentName: 'Giay_Chung_Nhan_HKD_Lac_Duong.pdf',
      isApproved: true, // Trang trại đã được duyệt
      approvalStatus: 'approved',
      approvalStatusLabel: 'Hồ sơ đã được phê duyệt'
    };
  }

  // --- Actions ---

  private stockRequest = 0;
  fetchProductsFromBackend(history = false): void {
    const request = ++this.stockRequest;
    this.products.set([]);
    this.inventoryMovements.set([]);
    this.vendorApi.listProducts({limit:100}).subscribe({
      next: (res) => {
        if (request === this.stockRequest && res?.items?.length) {
          const mapped: VendorProduct[] = res.items.filter(item => item.visibility !== 'ARCHIVED').map((item: any) => {
            const rev = item.currentRevision || item.revisions?.[0] || item.publishedRevision || item;
            const imgList = (rev.images || []).map((img: any) =>
              (img.url || img.storageKey)?.startsWith('http') ? (img.url || img.storageKey) : `${environment.apiUrl}/products/${item.id}/images/${img.id}`
            );
            const featured = imgList[0] || 'https://placehold.co/600x400/png?text=N%C3%B4ng+s%E1%BA%A3n';
            const onHand = Number(item.inventory?.onHandQuantity ?? 0);
            const reserved = Number(item.inventory?.reservedQuantity ?? 0);
            const available = Math.max(0, onHand - reserved);

            return {
              id: item.id,
              sku: item.sku || '',
              name: rev.name || item.name || 'Sản phẩm',
              category: rev.category?.name || 'Rau củ',
              unit: (rev.saleUnit || 'kg').toLowerCase(),
              basePrice: rev.unitPriceVnd || item.unitPriceVnd || 0,
              priceTiers: [{ minQty: Number(rev.minimumOrderQuantity) || 1, maxQty: null, unitPrice: rev.unitPriceVnd || item.unitPriceVnd || 0 }],
              onHandQty: onHand,
              reservedQty: reserved,
              availableQty: available,
              minOrderQty: Number(rev.minimumOrderQuantity) || 1,
              status: item.visibility === 'ACTIVE' && item.publishedRevision ? 'active' : 'hidden',
              reviewStatus: item.revisions?.[0]?.status,
              featuredImage: featured,
              images: imgList,
              certificationName: rev.certificationClaims?.labels?.join(', ') || 'Chưa khai báo',
              origin: rev.originProvince || 'Chưa khai báo',
              description: rev.description || '',
              updatedAt: new Date(item.updatedAt || Date.now()).toLocaleDateString('vi-VN')
            };
          });
          this.products.set(mapped);
          if (history) {
            forkJoin(mapped.map(product => this.vendorApi.getInventoryHistory(product.id).pipe(
              map(rows => rows.map((row): InventoryMovement => ({
                id:row.id, productId:product.id, productName:product.name,
                type:Number(row.changeQuantity)>0 ? 'inbound' : 'adjustment_audit',
                typeLabel:Number(row.changeQuantity)>0 ? 'Nhập kho' : 'Điều chỉnh',
                quantityChange:Number(row.changeQuantity), balanceAfter:Number(row.newQuantity),
                referenceDoc:product.sku, note:row.reason === 'Initial stock from synthetic development dataset' ? 'Nhập kho ban đầu' : row.reason, timestamp:row.createdAt
              })))
            ))).subscribe({
              next: groups => {
                if (request !== this.stockRequest) return;
                const history = groups.flat().sort((a,b) => b.timestamp.localeCompare(a.timestamp));
                this.inventoryMovements.set(history.map(row => ({...row,timestamp:new Date(row.timestamp).toLocaleString('vi-VN')})));
              },
              error: () => this.notification.error('Không tải được lịch sử kho', 'Lỗi')
            });
          }
        }
      },
      error: () => this.notification.error('Không tải được sản phẩm', 'Lỗi')
    });
  }

  mapBackendVendorOrder(o: any): VendorOrder {
    const statusMap: Record<string, VendorOrderStatus> = {
      'AWAITING_CONFIRMATION': 'pending_confirmation',
      'CONFIRMED': 'confirmed',
      'PENDING_PAYMENT': 'pending_confirmation',
      'FINANCIAL_AUTHORIZED': 'confirmed',
      'PAID': 'confirmed',
      'PREPARING': 'preparing',
      'READY_TO_SHIP': 'preparing',
      'SHIPPED': 'shipped',
      'DELIVERED': 'delivered',
      'COMPLETED': 'delivered',
      'CANCELLED': 'rejected'
    };
    const mappedStatus = statusMap[o.status] || 'pending_confirmation';
    const items = (o.items || []).map((it: any) => ({
      productId: it.productId,
      productName: it.productNameSnapshot || 'Nông sản',
      sku: it.productId,
      unit: (it.saleUnitSnapshot || 'kg').toLowerCase(),
      quantity: Number(it.quantity) || 1,
      unitPrice: Number(it.unitPriceVnd) || 0,
      amount: Number(it.lineSubtotalVnd) || 0,
      image: ''
    }));

    const statusLabels: Record<string, { label: string; badge: string }> = {
      'AWAITING_CONFIRMATION': { label: 'Chờ xác nhận', badge: 'bg-[#fef9c3] text-[#854d0e] border-[#fef08a]' },
      'CONFIRMED': { label: 'Đã xác nhận', badge: 'bg-[#dcfce7] text-[#166534] border-[#bbf7d0]' },
      'PENDING_PAYMENT': { label: 'Chờ thanh toán', badge: 'bg-[#fef9c3] text-[#854d0e] border-[#fef08a]' },
      'FINANCIAL_AUTHORIZED': { label: 'Đã xác nhận điều kiện thanh toán', badge: 'bg-[#dcfce7] text-[#166534] border-[#bbf7d0]' },
      'PAID': { label: 'Đã thanh toán, chờ chuẩn bị hàng', badge: 'bg-[#dcfce7] text-[#166534] border-[#bbf7d0]' },
      'PREPARING': { label: 'Đang chuẩn bị', badge: 'bg-[#ccfbf1] text-[#115e59] border-[#99f6e4]' },
      'READY_TO_SHIP': { label: 'Sẵn sàng giao', badge: 'bg-[#e0f2fe] text-[#0369a1] border-[#bae6fd]' },
      'SHIPPED': { label: 'Đã xuất hàng', badge: 'bg-[#e0f2fe] text-[#0369a1] border-[#bae6fd]' },
      'DELIVERED': { label: 'Đã giao tới nơi', badge: 'bg-[#eaf4ee] text-[#0d623b] border-[#c2e1cd]' },
      'COMPLETED': { label: 'Hoàn tất nghiệm thu', badge: 'bg-[#eaf4ee] text-[#0d623b] border-[#c2e1cd]' },
      'CANCELLED': { label: 'Đã hủy / Từ chối', badge: 'bg-rose-100 text-rose-800 border-rose-200' }
    };

    const cfg = statusLabels[o.status] || { label: 'Đang xử lý', badge: 'bg-stone-100 text-stone-700 border-stone-200' };

    return {
      id: o.id,
      orderNumber: o.orderNumber,
      parentOrderId: o.orderNumber ? o.orderNumber.replace(/-\d+$/, '') : 'PO-ORDER',
      rawBackendStatus: o.status,
      paymentMode: o.paymentMode,
      financialStatus: o.financialStatus,
      shippedAt: o.shippedAt ?? null,
      deliveredAt: o.deliveredAt ?? null,
      acceptedAt: o.acceptedAt ?? null,
      buyerName: 'Người mua',
      buyerCompany: o.deliveryProvince || 'Chưa có thông tin',
      buyerPhone: 'Đã ẩn',
      deliveryAddress: o.deliveryProvince || 'Chưa có thông tin',
      receivingWindow: 'Chưa xác định',
      confirmationDeadline: o.estimatedReadyAt || '—',
      trackingCode: o.trackingCode ?? '',
      paymentStatus: o.paymentStatus,
      vendorId: o.vendorId,
      vendorName: o.vendorDisplayName,
      status: mappedStatus,
      statusLabel: cfg.label,
      statusBadgeClass: cfg.badge,
      items,
      subtotal: Number(o.merchandiseSubtotalVnd) || 0,
      shippingFee: Number(o.shippingFeeVnd) || 0,
      totalAmount: Number(o.totalVnd) || 0,
      confirmedAt: o.confirmedAt,
      rejectionReason: o.rejectionReason,
      estimatedReadyAt: o.estimatedReadyAt,
      vendorNote: o.vendorNote,
      timeline: [
        {
          title: 'Đơn hàng được ghi nhận trên hệ thống',
          description: `Mã đơn hàng: ${o.orderNumber || o.id}. Trạng thái: ${cfg.label}.`,
          timestamp: o.createdAt ? new Date(o.createdAt).toLocaleString('vi-VN') : '—',
          actor: 'Hệ thống Kaggri'
        }
      ],
      createdAt: o.createdAt ? new Date(o.createdAt).toLocaleDateString('vi-VN') : '—'
    };
  }

  private upsertBackendOrder(rawOrder: any): VendorOrder {
    const mapped = this.mapBackendVendorOrder(rawOrder);
    const current = this.orders();
    const exists = current.some(item => item.id === mapped.id);
    const updated = exists
      ? current.map(item => (item.id === mapped.id ? mapped : item))
      : [mapped, ...current];
    this.orders.set(updated);
    this.storage.setItem(this.STORAGE_ORDERS, updated);
    return mapped;
  }

  readonly ordersError = signal(false);
  readonly ordersLoading = signal(false);
  private orderRequest = 0;

  fetchOrdersFromBackend(): void {
    const request = ++this.orderRequest;
    this.orders.set([]);
    this.ordersError.set(false);
    this.ordersLoading.set(true);
    this.orderApi.listVendorOrders().subscribe({
      next: result => {
        if (request !== this.orderRequest) return;
        this.orders.set((result?.items ?? []).map(order => this.mapBackendVendorOrder(order)));
        this.ordersError.set(!result);
        this.ordersLoading.set(false);
      },
      error: () => {
        if (request !== this.orderRequest) return;
        this.ordersError.set(true);
        this.ordersLoading.set(false);
      }
    });
  }

  confirmPreorderBackend(orderId: string, payload: { estimatedReadyAt: string; vendorNote?: string }, callback?: (updated?: VendorOrder) => void): void {
    this.orderApi.confirmPreorder(orderId, payload).subscribe({
      next: (res) => {
        const mapped = res ? this.upsertBackendOrder(res) : undefined;
        this.notification.success('Đã xác nhận cung ứng. Người mua có thể thanh toán khi tất cả nhà cung cấp xác nhận.', 'Xác nhận thành công');
        this.fetchOrdersFromBackend();
        if (callback) callback(mapped);
      },
      error: (err) => {
        callback?.();
        const msg = extractApiError(err, 'Không thể xác nhận đơn đặt trước').message;
        this.notification.error(msg, 'Lỗi xác nhận');
      }
    });
  }

  rejectPreorderBackend(orderId: string, payload: { reason: string }, callback?: (updated?: VendorOrder) => void): void {
    this.orderApi.rejectPreorder(orderId, payload).subscribe({
      next: (res) => {
        const mapped = res ? this.upsertBackendOrder(res) : undefined;
        this.notification.warning('Đã từ chối. Toàn bộ đơn đặt trước đã bị hủy.', 'Đã từ chối');
        this.fetchOrdersFromBackend();
        if (callback) callback(mapped);
      },
      error: (err) => {
        callback?.();
        const msg = extractApiError(err, 'Không thể từ chối đơn hàng').message;
        this.notification.error(msg, 'Lỗi');
      }
    });
  }

  prepareOrderBackend(orderId: string, callback?: (updated?: VendorOrder) => void): void {
    this.orderApi.prepareOrder(orderId).subscribe({
      next: (res) => {
        const mapped = res ? this.upsertBackendOrder(res) : undefined;
        this.notification.success('Đã chuyển đơn hàng sang trạng thái Đang chuẩn bị hàng!', 'Thành công');
        this.fetchOrdersFromBackend();
        if (callback) callback(mapped);
      },
      error: (err) => {
        callback?.();
        const msg = extractApiError(err, 'Chỉ có thể chuẩn bị hàng khi đơn đã đáp ứng điều kiện thanh toán.').message;
        this.notification.error(msg, 'Chưa thể chuẩn bị');
      }
    });
  }

  allocateStockBackend(orderId: string, callback?: (updated?: VendorOrder) => void): void {
    this.orderApi.allocateStock(orderId).subscribe({
      next: (res) => {
        const mapped = res ? this.upsertBackendOrder(res) : undefined;
        this.notification.success('Đã phân bổ tồn kho thực tế cho đơn hàng thành công!', 'Phân bổ kho');
        this.fetchOrdersFromBackend();
        if (callback) callback(mapped);
      },
      error: (err) => {
        callback?.();
        const msg = extractApiError(err, 'Lỗi khi phân bổ tồn kho thực tế').message;
        this.notification.error(msg, 'Lỗi');
      }
    });
  }

  readyToShipBackend(orderId: string, callback?: (updated?: VendorOrder) => void): void {
    this.orderApi.readyToShip(orderId).subscribe({
      next: (res) => {
        const mapped = res ? this.upsertBackendOrder(res) : undefined;
        this.notification.success('Đã báo sẵn sàng giao hàng.', 'Sẵn sàng giao');
        this.fetchOrdersFromBackend();
        if (callback) callback(mapped);
      },
      error: (err) => {
        callback?.();
        const msg = extractApiError(err, 'Lỗi khi chuyển trạng thái sẵn sàng giao').message;
        this.notification.error(msg, 'Lỗi');
      }
    });
  }

  shipOrderBackend(orderId: string, trackingCode: string, callback?: (updated?: VendorOrder) => void): void {
    this.orderApi.shipOrder(orderId,trackingCode).subscribe({
      next: (res) => {
        const mapped = res ? this.upsertBackendOrder(res) : undefined;
        this.notification.success('Đã giao đơn hàng cho đơn vị vận chuyển.', 'Giao vận chuyển');
        this.fetchOrdersFromBackend();
        if (callback) callback(mapped);
      },
      error: (err) => {
        callback?.();
        const msg = extractApiError(err, 'Không thể chuyển trạng thái Giao vận chuyển').message;
        this.notification.error(msg, 'Lỗi giao vận chuyển');
      }
    });
  }

  deliverOrderBackend(orderId: string, callback?: (updated?: VendorOrder) => void): void {
    this.orderApi.deliverOrder(orderId).subscribe({
      next: (res) => {
        const mapped = res ? this.upsertBackendOrder(res) : undefined;
        this.notification.success('Đã xác nhận giao tới nơi. Người mua có thể nghiệm thu đơn hàng.', 'Đã giao tới nơi');
        this.fetchOrdersFromBackend();
        if (callback) callback(mapped);
      },
      error: (err) => {
        callback?.();
        const msg = extractApiError(err, 'Không thể xác nhận đã giao tới nơi').message;
        this.notification.error(msg, 'Lỗi xác nhận giao hàng');
      }
    });
  }

  toggleProductStatus(productId: string): void {
    const product = this.products().find(item => item.id === productId);
    if (!product) return;
    this.vendorApi.updateVisibility(productId, product.status === 'active' ? 'HIDDEN' : 'ACTIVE').subscribe({
      next: () => this.fetchProductsFromBackend(),
      error: err => this.notification.error(extractApiError(err,'Không thể đổi trạng thái').message,'Lỗi')
    });
  }

  archiveProduct(productId: string, done: (error?: string) => void): void {
    const product = this.products().find(item => item.id === productId);
    if (!product || product.onHandQty > 0 || product.reservedQty > 0) {
      done('Hãy xử lý hết tồn kho và lượng giữ chỗ trước khi lưu trữ.');
      return;
    }
    this.vendorApi.updateVisibility(productId,'ARCHIVED').subscribe({
      next: () => { this.fetchProductsFromBackend(); done(); },
      error: err => done(extractApiError(err,'Không thể lưu trữ sản phẩm').message)
    });
  }

// Fix VND-07: Confirm order updates reserved stock and available stock reactively!
confirmOrder(orderId: string): void {
  const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) + ' hôm nay';

  const updatedOrders = this.orders().map(o => {
    if (o.id === orderId) {
      // Fix VND-07: Deduct from available, add to reserved
      o.items.forEach(it => {
        this.reserveStock(it.productId, it.quantity);
      });

      return {
        ...o,
        status: 'confirmed' as const,
        statusLabel: 'Đã xác nhận',
        statusBadgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
        timeline: [
          ...o.timeline,
          {
            title: 'Trang trại đã xác nhận có thể giao',
            description: 'Đã giữ tồn kho sẵn sàng thu hoạch đóng thùng đúng hẹn.',
            timestamp: nowStr,
            actor: 'Chủ trang trại'
          }
        ]
      };
    }
    return o;
  });

  this.orders.set(updatedOrders);
  this.storage.setItem(this.STORAGE_ORDERS, updatedOrders);
  this.notification.success(`Đã xác nhận đơn hàng ${orderId}. Tồn kho đã được tự động giữ!`, 'Xác nhận thành công');
}

// Fix VND-02, VND-03, VND-04: Reject order with reason & clean timeline
rejectOrder(orderId: string, reason: string): void {
  const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) + ' hôm nay';

  const updatedOrders = this.orders().map(o => {
    if (o.id === orderId) {
      return {
        ...o,
        status: 'rejected' as const,
        statusLabel: 'Từ chối giao',
        statusBadgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
        rejectionReason: reason, // Fix VND-04: Lưu lý do từ chối
        rejectedAt: nowStr,
        timeline: [
          ...o.timeline,
          {
            title: 'Người bán từ chối nhận đơn',
            description: `Lý do: "${reason}".`,
            timestamp: nowStr,
            actor: 'Chủ trang trại',
            isReject: true // Fix VND-02: Không hiển thị mốc xác nhận giả mạo
          }
        ]
      };
    }
    return o;
  });

  this.orders.set(updatedOrders);
  this.storage.setItem(this.STORAGE_ORDERS, updatedOrders);
  this.notification.warning(`Đã ghi nhận từ chối đơn hàng ${orderId}.`, 'Đã từ chối đơn');
}

// Fix VND-08: Update shipping status
updateShippingStatus(orderId: string, status: 'preparing' | 'shipped' | 'delivered', trackingCode ?: string): void {
  const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) + ' hôm nay';

  const statusLabels: Record<string, { label: string; badge: string; desc: string }> = {
  preparing: {
    label: 'Đang chuẩn bị',
      badge: 'bg-blue-100 text-blue-800 border-blue-200',
        desc: 'Đang thu hoạch và đóng thùng bảo quản lạnh.'
  },
  shipped: {
    label: 'Đã xuất hàng',
      badge: 'bg-purple-100 text-purple-800 border-purple-200',
        desc: `Đã bàn giao cho đơn vị vận tải lạnh (Mã vận đơn: ${trackingCode || 'TRK-LD-991'}).`
  },
  delivered: {
    label: 'Đã giao đến bên mua',
      badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
        desc: 'Đã bàn giao tại kho bên mua, chờ ký nhận nghiệm thu.'
  }
};

const cfg = statusLabels[status];

const updated = this.orders().map(o => {
  if (o.id === orderId) {
    return {
      ...o,
      status,
      statusLabel: cfg.label,
      statusBadgeClass: cfg.badge,
      trackingCode: trackingCode || o.trackingCode,
      timeline: [
        ...o.timeline,
        {
          title: cfg.label,
          description: cfg.desc,
          timestamp: nowStr,
          actor: 'Chủ trang trại'
        }
      ]
    };
  }
  return o;
});

this.orders.set(updated);
this.storage.setItem(this.STORAGE_ORDERS, updated);
this.notification.success(`Đã cập nhật đơn ${orderId} sang trạng thái "${cfg.label}".`, 'Cập nhật tiến trình');
  }

  // Stock helpers
  private reserveStock(productId: string, qty: number): void {
  const updated = this.products().map(p => {
    if (p.id === productId) {
      const reserved = p.reservedQty + qty;
      const available = Math.max(0, p.onHandQty - reserved);
      return {
        ...p,
        reservedQty: reserved,
        availableQty: available
      };
    }
    return p;
  });
  this.products.set(updated);
  this.storage.setItem(this.STORAGE_PRODUCTS, updated);
}

// Fix VND-15: Record inbound stock and save to movement history
recordInboundStock(productId: string, qty: number, note: string): void {
  const p = this.products().find(item => item.id === productId);
  if(!p) return;

  // Gửi điều chỉnh tồn kho nguyên tử lên Backend
  if (this.stockSaving()) return;
  this.stockSaving.set(true);
  this.vendorApi.adjustInventory(productId, qty, note || 'Nhập kho thu hoạch').subscribe({
    next: () => {
      this.stockSaving.set(false);
      this.fetchProductsFromBackend(true);
      this.notification.success('Đã cập nhật tồn kho', 'Nhập kho');
    },
    error: err => {
      this.stockSaving.set(false);
      this.notification.error(extractApiError(err,'Không thể nhập kho').message,'Lỗi');
    }
  });
}

readonly stockSaving = signal(false);


// Fix VND-14: Harvest plan management (Add / Edit / Delete)
saveHarvestPlan(plan: Partial<HarvestPlan>, isEdit = false): void {
  if(isEdit && plan.id) {
  const updated = this.harvestPlans().map(h => h.id === plan.id ? { ...h, ...plan } as HarvestPlan : h);
  this.harvestPlans.set(updated);
  this.storage.setItem(this.STORAGE_HARVESTS, updated);
  this.notification.success('Đã cập nhật kế hoạch thu hoạch nguồn cung!', 'Lưu thành công');
} else {
  const newPlan: HarvestPlan = {
    id: 'HP-' + Math.floor(10 + Math.random() * 90),
    productId: plan.productId || 'SP-101',
    productName: plan.productName || 'Nông sản',
    harvestDate: plan.harvestDate || '10/11/2026',
    expectedQty: plan.expectedQty || 1000,
    unit: plan.unit || 'kg',
    confidence: plan.confidence || 'high',
    confidenceLabel: plan.confidence === 'high' ? 'Độ chắc chắn cao' : 'Ước tính',
    alreadyCommittedQty: 0,
    availableForPreorder: plan.expectedQty || 1000,
    notes: plan.notes || ''
  };
  const updated = [newPlan, ...this.harvestPlans()];
  this.harvestPlans.set(updated);
  this.storage.setItem(this.STORAGE_HARVESTS, updated);
  this.notification.success('Đã thêm kế hoạch thu hoạch mới!', 'Thành công');
}
  }

deleteHarvestPlan(planId: string): void {
  const updated = this.harvestPlans().filter(h => h.id !== planId);
  this.harvestPlans.set(updated);
  this.storage.setItem(this.STORAGE_HARVESTS, updated);
  this.notification.info('Đã xóa kế hoạch thu hoạch.', 'Đã xóa');
}

// Fix VND-16: Subscriptions response (Accept / Reject / Propose other)
respondSubscription(id: string, action: 'accepted' | 'rejected' | 'counter_proposed', counterPrice ?: number, notes ?: string): void {
  const updated = this.subscriptions().map(s => {
    if (s.id === id) {
      return {
        ...s,
        status: action,
        vendorProposedPrice: counterPrice,
        vendorNotes: notes
      };
    }
    return s;
  });

  this.subscriptions.set(updated);
  this.storage.setItem(this.STORAGE_SUBSCRIPTIONS, updated);

  const msgs = {
    accepted: 'Đã xác nhận cung ứng định kỳ theo lịch của Người mua!',
    rejected: 'Đã từ chối đề nghị cung ứng định kỳ.',
    counter_proposed: `Đã gửi đề xuất giá mới (${counterPrice?.toLocaleString('vi-VN')} ₫/kg) cho Người mua!`
  };
  this.notification.success(msgs[action], 'Xử lý thành công');
}

// Fix VND-17: Reply to dispute & sync with settlement deduction
replyDispute(disputeId: string, replyMessage: string, acceptRefund = true): void {
  const updatedDisputes = this.disputes().map(d => {
    if (d.id === disputeId) {
      return {
        ...d,
        vendorReply: replyMessage,
        vendorRepliedAt: 'Vừa xong',
        status: 'vendor_replied' as const,
        statusLabel: 'Người bán đã phản hồi'
      };
    }
    return d;
  });

  this.disputes.set(updatedDisputes);
  this.storage.setItem(this.STORAGE_DISPUTES, updatedDisputes);

  // If accepted refund, sync with Settlement (Fix VND-17)
  if(acceptRefund) {
    const d = this.disputes().find(item => item.id === disputeId);
    if (d) {
      const curSettlement = this.settlement();
      const newDeductions = curSettlement.resolvedDisputeDeductions + d.claimAmount;
      const newNet = curSettlement.totalGrossSales - curSettlement.platformFeeAmount - curSettlement.escrowReserveAmount - newDeductions;
      this.settlement.set({
        ...curSettlement,
        resolvedDisputeDeductions: newDeductions,
        netPayoutAmount: newNet
      });
    }
  }

    this.notification.success('Đã gửi phản hồi khiếu nại tới Người mua & Admin.', 'Đã phản hồi');
}

// Fix VND-22..VND-31: Update Onboarding KYC Profile
updateKycProfile(profileData: Partial<VendorKycProfile>): void {
  const updated: VendorKycProfile = {
    ...this.kycProfile(),
    ...profileData,
    isApproved: false,
    approvalStatus: 'pending',
    approvalStatusLabel: 'Hồ sơ đang chờ Admin xét duyệt'
  };
  this.kycProfile.set(updated);
  this.storage.setItem(this.STORAGE_KYC, updated);
  this.notification.success('Đã nộp hồ sơ đăng ký bán hàng. Admin sẽ xét duyệt trong 24 giờ làm việc.', 'Nộp hồ sơ thành công');
}
}

