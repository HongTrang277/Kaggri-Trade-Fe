import { ToastService } from '../../../shared/components/toast/toast.service';

export function handleFinanceApiError(
  err: any,
  toast: ToastService,
  fallbackMessage: string,
  onStaleVersion?: () => void,
): void {
  const code = err?.error?.code;
  if (err?.status === 409 || code === 'STALE_VERSION') {
    toast.warning(
      'Dữ liệu vừa được cập nhật ở phiên khác (409 STALE_VERSION). Hệ thống đang tải lại phiên bản mới nhất.',
      'Phiên bản dữ liệu thay đổi',
    );
    if (onStaleVersion) onStaleVersion();
    return;
  }

  if (err?.status === 403 || code === 'FORBIDDEN') {
    toast.error(
      'Tài khoản quản trị hiện tại không có quyền thực hiện thao tác tài chính này (403 Forbidden).',
      'Không đủ quyền',
    );
    return;
  }

  toast.error(err?.error?.message || fallbackMessage, 'Thao tác thất bại');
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

export function getStatusBadge(status: string): { label: string; cls: string } {
  switch (status) {
    case 'SUBMITTED':
      return { label: 'Chờ duyệt (SUBMITTED)', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
    case 'UNDER_REVIEW':
      return { label: 'Đang rà soát (UNDER_REVIEW)', cls: 'bg-sky-50 text-sky-800 border-sky-200' };
    case 'APPROVED':
    case 'ACTIVE':
    case 'SUCCEEDED':
    case 'PAID':
    case 'RECONCILED':
      return { label: status, cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
    case 'PENDING_ACCEPTANCE':
      return { label: 'Chờ Buyer xác nhận', cls: 'bg-indigo-50 text-indigo-800 border-indigo-200' };
    case 'SUSPENDED':
    case 'REJECTED':
    case 'FAILED':
    case 'OVERDUE':
    case 'REVERSED':
      return { label: status, cls: 'bg-rose-50 text-rose-800 border-rose-200' };
    case 'UNKNOWN':
      return { label: 'UNKNOWN (Cần đối soát)', cls: 'bg-amber-100 text-amber-900 border-amber-300' };
    case 'FINALIZED':
      return { label: 'Đã chốt kỳ (FINALIZED)', cls: 'bg-indigo-50 text-indigo-800 border-indigo-200' };
    case 'CALCULATED':
      return { label: 'Đã tính toán (CALCULATED)', cls: 'bg-sky-50 text-sky-800 border-sky-200' };
    case 'DRAFT':
      return { label: 'Nháp (DRAFT)', cls: 'bg-stone-100 text-stone-700 border-stone-200' };
    case 'DUE_TODAY':
      return { label: 'Đến hạn hôm nay', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
    case 'NOT_DUE':
    case 'SETTLED':
    case 'CLOSED':
      return { label: status, cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
    default:
      return { label: status, cls: 'bg-stone-100 text-stone-700 border-stone-200' };
  }
}
