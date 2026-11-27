import { ToastService } from '../../../shared/components/toast/toast.service';
import type { DebtPaymentMode } from '../../../shared/models/debt.model';
import { formatDebtMessage, getPaymentModeLabel, PAYMENT_MODE_LABELS } from '../../buyer/utils/debt-labels';

export function handleFinanceApiError(
  err: any,
  toast: ToastService,
  fallbackMessage: string,
  onStaleVersion?: () => void,
): void {
  const code = err?.error?.code;
  if (err?.status === 409 || code === 'STALE_VERSION') {
    toast.warning(
      onStaleVersion
        ? 'Dữ liệu đã thay đổi. Đang tải lại thông tin.'
        : 'Dữ liệu đã thay đổi. Vui lòng tải lại thông tin.',
      'Dữ liệu đã thay đổi',
    );
    if (onStaleVersion) onStaleVersion();
    return;
  }

  if (err?.status === 403 || code === 'FORBIDDEN') {
    toast.error(
      'Tài khoản của bạn không có quyền thực hiện thao tác này.',
      'Không đủ quyền',
    );
    return;
  }

  toast.error(formatDebtMessage(err?.error?.message, fallbackMessage), 'Thao tác thất bại');
}

export function formatFinanceDate(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (isNaN(d.getTime())) return value;
  return d.toLocaleDateString('vi-VN');
}

export function formatFinanceDateTime(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (isNaN(d.getTime())) return value;
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function toIsoDateInput(value?: string | null): string {
  const d = value ? new Date(value) : new Date();
  if (isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  return d.toISOString().slice(0, 10);
}

const FINANCE_LABELS: Readonly<Record<string, string>> = {
  AR: 'Khoản phải thu',
  AP: 'Khoản phải trả',
  VENDOR: 'Nhà cung cấp',
  BUYER: 'Người mua',
  CARRIER: 'Đơn vị vận chuyển',
  KAGGRI: 'Kaggri',
  OTHER: 'Bên khác',
  SUBMITTED: 'Chờ duyệt',
  UNDER_REVIEW: 'Đang rà soát',
  APPROVED: 'Đã phê duyệt',
  ACTIVE: 'Đang có hiệu lực',
  EXPIRED: 'Hết hiệu lực',
  SUSPENDED: 'Tạm khóa',
  PENDING_ACCEPTANCE: 'Chờ người mua xác nhận',
  NOT_APPLIED: 'Chưa đăng ký',
  REJECTED: 'Đã từ chối',
  UNKNOWN: 'Chưa rõ kết quả',
  CREATED: 'Đã tạo',
  PROCESSING: 'Đang xử lý',
  SUCCEEDED: 'Thành công',
  FAILED: 'Thất bại',
  REVERSED: 'Đã hoàn trả',
  CANCELLED: 'Đã hủy',
  FINALIZED: 'Đã chốt kỳ',
  CALCULATED: 'Đã tính số tiền',
  RECONCILED: 'Đã đối chiếu',
  DRAFT: 'Bản nháp',
  PAID: 'Đã thanh toán',
  UNPAID: 'Chưa thanh toán',
  PARTIALLY_PAID: 'Đã trả một phần',
  DUE_TODAY: 'Đến hạn hôm nay',
  NOT_DUE: 'Chưa đến hạn',
  OVERDUE: 'Quá hạn',
  SETTLED: 'Đã thanh toán đủ',
  OPEN: 'Đang theo dõi',
  CLOSED: 'Đã đóng',
  VOIDED: 'Đã hủy',
  PENDING: 'Chờ xử lý',
  HELD: 'Đang tạm giữ',
  AVAILABLE: 'Có thể chi trả',
  FINALIZED_UNPAID: 'Đã chốt, chờ chi',
  PARTIALLY_RELEASED: 'Đã giải tỏa một phần',
  RELEASED: 'Đã giải tỏa',
  APPLIED_TO_ADJUSTMENT: 'Đã dùng để điều chỉnh',
  G3_A: 'Biên bản đối soát đồng thuận',
  G3_B: 'Biên bản điều chỉnh hoặc bù trừ',
  G3_C: 'Thỏa thuận tạm giữ hoặc giải tỏa',
  PENDING_SIGNATURE: 'Chờ ký',
  EFFECTIVE: 'Đang có hiệu lực',
};

export function getFinanceLabel(value?: string | null): string {
  if (!value) return '—';
  if (Object.hasOwn(FINANCE_LABELS, value)) return FINANCE_LABELS[value]!;
  if (Object.hasOwn(PAYMENT_MODE_LABELS, value)) {
    return getPaymentModeLabel(value as DebtPaymentMode);
  }
  return 'Chưa xác định';
}

export function getPaymentModesLabel(modes?: DebtPaymentMode[] | null): string {
  return modes?.map(getPaymentModeLabel).join(', ') || '—';
}

export function percentToBasisPoints(percent: number | null): number {
  return Math.round((percent ?? 0) * 100);
}

export function getStatusBadge(status: string): { label: string; cls: string } {
  const label = getFinanceLabel(status);
  switch (status) {
    case 'SUBMITTED':
    case 'DUE_TODAY':
      return { label, cls: 'bg-amber-50 text-amber-800 border-amber-200' };
    case 'UNDER_REVIEW':
    case 'CALCULATED':
      return { label, cls: 'bg-sky-50 text-sky-800 border-sky-200' };
    case 'APPROVED':
    case 'ACTIVE':
    case 'SUCCEEDED':
    case 'PAID':
    case 'RECONCILED':
    case 'NOT_DUE':
    case 'SETTLED':
    case 'CLOSED':
      return { label, cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
    case 'PENDING_ACCEPTANCE':
    case 'FINALIZED':
      return { label, cls: 'bg-indigo-50 text-indigo-800 border-indigo-200' };
    case 'SUSPENDED':
    case 'REJECTED':
    case 'FAILED':
    case 'OVERDUE':
    case 'REVERSED':
      return { label, cls: 'bg-rose-50 text-rose-800 border-rose-200' };
    case 'UNKNOWN':
      return { label, cls: 'bg-amber-100 text-amber-900 border-amber-300' };
    default:
      return { label, cls: 'bg-stone-100 text-stone-700 border-stone-200' };
  }
}
