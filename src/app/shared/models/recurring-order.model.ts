import { SaleUnit } from './cart.model';
import { DeliveryAddress } from './checkout.model';

export type RecurringOrderStatus = 'PENDING_VENDOR' | 'ACTIVE' | 'PAUSED' | 'REJECTED' | 'CANCELLED' | 'COMPLETED';
export type RecurringOccurrenceStatus = 'AWAITING_BUYER' | 'ORDERED' | 'SKIPPED' | 'EXPIRED';

export interface RecurringOccurrence {
  id: string;
  /** YYYY-MM-DD theo giờ Việt Nam. */
  deliveryDate: string;
  status: RecurringOccurrenceStatus;
  orderNumber: string | null;
  orderStatus: string | null;
}

export interface RecurringOrder {
  id: string;
  productId: string;
  productName: string;
  saleUnit: SaleUnit;
  vendorDisplayName: string;
  quantity: number;
  referenceUnitPriceVnd: number;
  currentUnitPriceVnd: number | null;
  weekdays: number[];
  intervalWeeks: number;
  startDate: string;
  endDate: string;
  nextDeliveryDate: string | null;
  status: RecurringOrderStatus;
  rejectionReason: string | null;
  deliveryProvince: string;
  /** Chỉ có khi Buyer xem lịch của mình. */
  deliveryAddress?: DeliveryAddress;
  issue?: string | null;
  createdAt: string;
  occurrences: RecurringOccurrence[];
}

export interface CreateRecurringOrderPayload {
  productId: string;
  quantity: number;
  weekdays: number[];
  intervalWeeks: number;
  startDate: string;
  endDate: string;
  deliveryAddress: DeliveryAddress;
}

/** Thứ theo ISO: 1 = Thứ Hai ... 7 = Chủ nhật. */
export const WEEKDAYS = [
  { value: 1, label: 'Thứ 2' },
  { value: 2, label: 'Thứ 3' },
  { value: 3, label: 'Thứ 4' },
  { value: 4, label: 'Thứ 5' },
  { value: 5, label: 'Thứ 6' },
  { value: 6, label: 'Thứ 7' },
  { value: 7, label: 'Chủ nhật' },
] as const;

export function describeSchedule(schedule: Pick<RecurringOrder, 'weekdays' | 'intervalWeeks'>): string {
  const days = WEEKDAYS.filter((day) => schedule.weekdays.includes(day.value)).map((day) => day.label);
  return `${days.join(', ')} ${schedule.intervalWeeks === 1 ? 'hằng tuần' : `mỗi ${schedule.intervalWeeks} tuần`}`;
}

export const RECURRING_STATUS_LABELS: Record<RecurringOrderStatus, { label: string; badgeClass: string }> = {
  PENDING_VENDOR: { label: 'Chờ nhà cung cấp', badgeClass: 'kt-badge-warning' },
  ACTIVE: { label: 'Đang chạy', badgeClass: 'kt-badge-success' },
  PAUSED: { label: 'Tạm dừng', badgeClass: 'kt-badge-neutral' },
  REJECTED: { label: 'Bị từ chối', badgeClass: 'kt-badge-danger' },
  CANCELLED: { label: 'Đã hủy', badgeClass: 'kt-badge-neutral' },
  COMPLETED: { label: 'Đã kết thúc', badgeClass: 'kt-badge-info' },
};

export const OCCURRENCE_STATUS_LABELS: Record<RecurringOccurrenceStatus, string> = {
  AWAITING_BUYER: 'Chờ người mua xác nhận',
  ORDERED: 'Đã tạo đơn',
  SKIPPED: 'Đã bỏ qua',
  EXPIRED: 'Quá hạn xác nhận',
};
