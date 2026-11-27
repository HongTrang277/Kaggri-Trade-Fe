import {
  CreditAccountStatus,
  CreditApplicationStatus,
  DebtDueStatus,
  DebtPaymentMode,
  DebtPaymentStatus,
  ExtensionRequestStatus,
  OrderFinancialStatus,
  ReceivablePaymentStatus,
} from '../../../shared/models/debt.model';

export const PAYMENT_MODE_LABELS: Record<DebtPaymentMode, { label: string; shortLabel: string; description: string; badgeClass: string }> = {
  FULL_PAYMENT: {
    label: 'Thanh toán toàn bộ',
    shortLabel: 'Trả trước 100%',
    description: 'Thanh toán 100% tiền hàng và phí vận chuyển ngay qua PayOS Escrow.',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  DEPOSIT_ON_RECEIPT: {
    label: 'Đặt cọc — trả phần còn lại khi nhận',
    shortLabel: 'Đặt cọc & Trả khi nhận',
    description: 'Đặt cọc trước một phần + phí ship; phần tiền hàng còn lại thanh toán khi nghiệm thu nhận hàng.',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  PARTIAL_CREDIT: {
    label: 'Mua chịu một phần',
    shortLabel: 'Trả trước + Công nợ',
    description: 'Thanh toán trước một phần theo hạn mức + phí ship; phần còn lại ghi nhận công nợ theo kỳ hạn.',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  FULL_CREDIT: {
    label: 'Mua chịu toàn bộ',
    shortLabel: 'Công nợ 100%',
    description: 'Sử dụng 100% hạn mức công nợ B2B được duyệt (thanh toán 0 ₫ khi đặt hàng nếu đủ điều kiện).',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
};

export const FINANCIAL_STATUS_LABELS: Record<OrderFinancialStatus, { label: string; badgeClass: string }> = {
  PENDING_AUTHORIZATION: {
    label: 'Chờ xác nhận điều kiện thanh toán',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  FINANCIAL_AUTHORIZED: {
    label: 'Đã xác nhận điều kiện thanh toán',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  FINANCIAL_EXCEPTION: {
    label: 'Ngoại lệ tài chính / Cần đối soát',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
  },
  CANCELLED: {
    label: 'Đã hủy nghĩa vụ tài chính',
    badgeClass: 'bg-stone-100 text-stone-600 border-stone-200',
  },
};

export const CREDIT_ACCOUNT_STATUS_LABELS: Record<CreditAccountStatus, { label: string; badgeClass: string }> = {
  NOT_APPLIED: {
    label: 'Chưa đăng ký hạn mức',
    badgeClass: 'bg-stone-100 text-stone-700 border-stone-200',
  },
  PENDING_ACCEPTANCE: {
    label: 'Chờ chấp nhận chính sách',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
  },
  ACTIVE: {
    label: 'Đang hoạt động',
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  },
  SUSPENDED: {
    label: 'Đang tạm khóa',
    badgeClass: 'bg-rose-100 text-rose-900 border-rose-300',
  },
  EXPIRED: {
    label: 'Đã hết hạn',
    badgeClass: 'bg-stone-200 text-stone-800 border-stone-300',
  },
};

export const CREDIT_APPLICATION_STATUS_LABELS: Record<CreditApplicationStatus, { label: string; badgeClass: string }> = {
  SUBMITTED: {
    label: 'Đã gửi hồ sơ',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
  },
  UNDER_REVIEW: {
    label: 'Đang thẩm định',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  APPROVED: {
    label: 'Đã phê duyệt',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  REJECTED: {
    label: 'Từ chối',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
  },
};

export const DUE_STATUS_LABELS: Record<DebtDueStatus, { label: string; badgeClass: string }> = {
  NOT_DUE: {
    label: 'Trong hạn',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  DUE_TODAY: {
    label: 'Đến hạn hôm nay',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  OVERDUE: {
    label: 'Quá hạn',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
  },
  SETTLED: {
    label: 'Đã tất toán',
    badgeClass: 'bg-stone-100 text-stone-700 border-stone-200',
  },
};

export const RECEIVABLE_PAYMENT_STATUS_LABELS: Record<ReceivablePaymentStatus, { label: string; badgeClass: string }> = {
  UNPAID: {
    label: 'Chưa thanh toán',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
  },
  PARTIALLY_PAID: {
    label: 'Thanh toán một phần',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  PAID: {
    label: 'Đã thanh toán đủ',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
};

export const DEBT_PAYMENT_STATUS_LABELS: Record<DebtPaymentStatus, { label: string; badgeClass: string }> = {
  PENDING: {
    label: 'Đang chờ thanh toán',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  SUCCEEDED: {
    label: 'Thành công',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  FAILED: {
    label: 'Thất bại',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
  },
  UNKNOWN: {
    label: 'Chưa rõ / Cần kiểm tra',
    badgeClass: 'bg-purple-50 text-purple-800 border-purple-200',
  },
  EXPIRED: {
    label: 'Hết hạn',
    badgeClass: 'bg-stone-100 text-stone-700 border-stone-200',
  },
  REVERSED: {
    label: 'Đã đảo giao dịch',
    badgeClass: 'bg-rose-100 text-rose-900 border-rose-300',
  },
};

export const EXTENSION_STATUS_LABELS: Record<ExtensionRequestStatus, { label: string; badgeClass: string }> = {
  SUBMITTED: {
    label: 'Đang chờ duyệt',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  APPROVED: {
    label: 'Đã duyệt gia hạn',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  REJECTED: {
    label: 'Từ chối gia hạn',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
  },
};

export interface BlockedReasonDisplay {
  code: string;
  message: string;
  actionLabel?: string;
  actionRoute?: string;
}

const BLOCKED_REASON_MAP: Record<string, Omit<BlockedReasonDisplay, 'code'>> = {
  CREDIT_NOT_APPROVED: {
    message: 'Tài khoản chưa được phê duyệt hạn mức tín dụng B2B.',
    actionLabel: 'Đăng ký hạn mức',
    actionRoute: '/buyer/credit/apply',
  },
  POLICY_NOT_ACCEPTED: {
    message: 'Bạn cần chấp nhận chính sách hạn mức tín dụng trước khi sử dụng.',
    actionLabel: 'Chấp nhận chính sách',
    actionRoute: '/buyer/debts',
  },
  CREDIT_SUSPENDED: {
    message: 'Tài khoản tín dụng đang bị tạm khóa.',
    actionLabel: 'Kiểm tra công nợ',
    actionRoute: '/buyer/debts',
  },
  CREDIT_ACCOUNT_SUSPENDED: {
    message: 'Tài khoản tín dụng đang bị tạm khóa.',
    actionLabel: 'Kiểm tra công nợ',
    actionRoute: '/buyer/debts',
  },
  CREDIT_ACCOUNT_EXPIRED: {
    message: 'Chính sách hạn mức tín dụng đã hết hiệu lực.',
    actionLabel: 'Gia hạn / Đăng ký lại',
    actionRoute: '/buyer/credit/apply',
  },
  POLICY_NOT_EFFECTIVE: {
    message: 'Chính sách hạn mức tín dụng chưa đến thời điểm hiệu lực.',
    actionLabel: 'Xem chi tiết hạn mức',
    actionRoute: '/buyer/debts',
  },
  OVERDUE_DEBT: {
    message: 'Tài khoản đang có khoản công nợ quá hạn cần thanh toán.',
    actionLabel: 'Thanh toán công nợ',
    actionRoute: '/buyer/debts',
  },
  CREDIT_LIMIT_EXCEEDED: {
    message: 'Giá trị ghi nợ vượt quá hạn mức tín dụng khả dụng hiện tại.',
    actionLabel: 'Xem hạn mức & trả nợ',
    actionRoute: '/buyer/debts',
  },
  PLATFORM_BUDGET_EXCEEDED: {
    message: 'Ngân sách tín dụng toàn sàn tạm thời đạt giới hạn.',
  },
  MODE_NOT_ALLOWED: {
    message: 'Chính sách tín dụng hiện tại không cho phép hình thức thanh toán này.',
  },
  DEPOSIT_ON_RECEIPT_NOT_ALLOWED: {
    message: 'Chính sách tín dụng hiện tại không cho phép đặt cọc khi nhận hàng.',
  },
};

export function describeBlockedReason(code: string): BlockedReasonDisplay {
  const found = BLOCKED_REASON_MAP[code];
  if (found) {
    return { code, ...found };
  }
  return { code, message: code };
}

export function getPaymentModeLabel(mode?: DebtPaymentMode | null): string {
  if (!mode) return 'Thanh toán toàn bộ';
  return PAYMENT_MODE_LABELS[mode]?.label ?? mode;
}

export function extractApiError(err: any, fallback = 'Đã xảy ra lỗi, vui lòng thử lại.'): {
  status?: number;
  code?: string;
  message: string;
} {
  const status = err?.status;
  const code = err?.error?.error?.code || err?.error?.code;
  const message =
    err?.error?.error?.message ||
    err?.error?.message ||
    err?.message ||
    fallback;
  return { status, code, message };
}

export function createIdempotencyKey(prefix = 'ktb'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
