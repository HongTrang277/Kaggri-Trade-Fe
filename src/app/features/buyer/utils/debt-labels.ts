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
    description: 'Trả toàn bộ tiền hàng và phí giao hàng khi đặt đơn.',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  DEPOSIT_ON_RECEIPT: {
    label: 'Đặt cọc — trả phần còn lại khi nhận',
    shortLabel: 'Đặt cọc, trả khi nhận',
    description: 'Trả tiền cọc và phí giao hàng khi đặt đơn. Trả phần tiền hàng còn lại sau khi xác nhận đã nhận hàng.',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  PARTIAL_CREDIT: {
    label: 'Mua chịu một phần',
    shortLabel: 'Trả trước một phần',
    description: 'Trả trước một phần tiền hàng và phí giao hàng. Trả phần còn lại theo hạn đã thỏa thuận.',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  FULL_CREDIT: {
    label: 'Mua chịu toàn bộ',
    shortLabel: 'Trả tiền hàng sau',
    description: 'Trả tiền hàng theo hạn đã thỏa thuận. Phí giao hàng được trả khi đặt đơn.',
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
    label: 'Cần kiểm tra thanh toán',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
  },
  CANCELLED: {
    label: 'Đã hủy thanh toán',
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
    label: 'Đang xác minh',
    badgeClass: 'bg-purple-50 text-purple-800 border-purple-200',
  },
  EXPIRED: {
    label: 'Hết hạn',
    badgeClass: 'bg-stone-100 text-stone-700 border-stone-200',
  },
  REVERSED: {
    label: 'Đã hủy ghi nhận',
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
    message: 'Nhà cung cấp chưa duyệt hạn mức mua chịu của bạn.',
    actionLabel: 'Đăng ký hạn mức',
    actionRoute: '/buyer/credit/apply',
  },
  POLICY_NOT_ACCEPTED: {
    message: 'Bạn cần chấp nhận điều khoản mua chịu của nhà cung cấp.',
    actionLabel: 'Chấp nhận chính sách',
    actionRoute: '/buyer/debts',
  },
  CREDIT_SUSPENDED: {
    message: 'Hạn mức mua chịu đang bị tạm khóa.',
    actionLabel: 'Kiểm tra công nợ',
    actionRoute: '/buyer/debts',
  },
  CREDIT_ACCOUNT_SUSPENDED: {
    message: 'Hạn mức mua chịu đang bị tạm khóa.',
    actionLabel: 'Kiểm tra công nợ',
    actionRoute: '/buyer/debts',
  },
  CREDIT_ACCOUNT_EXPIRED: {
    message: 'Hạn mức mua chịu đã hết hiệu lực.',
    actionLabel: 'Gia hạn / Đăng ký lại',
    actionRoute: '/buyer/credit/apply',
  },
  POLICY_NOT_EFFECTIVE: {
    message: 'Hạn mức mua chịu chưa đến ngày áp dụng.',
    actionLabel: 'Xem chi tiết hạn mức',
    actionRoute: '/buyer/debts',
  },
  OVERDUE_DEBT: {
    message: 'Tài khoản đang có khoản công nợ quá hạn cần thanh toán.',
    actionLabel: 'Thanh toán công nợ',
    actionRoute: '/buyer/debts',
  },
  CREDIT_LIMIT_EXCEEDED: {
    message: 'Số tiền trả sau vượt quá hạn mức còn lại.',
    actionLabel: 'Xem hạn mức và trả nợ',
    actionRoute: '/buyer/debts',
  },
  PLATFORM_BUDGET_EXCEEDED: {
    message: 'Phương thức mua chịu tạm thời đã đạt giới hạn.',
  },
  MODE_NOT_ALLOWED: {
    message: 'Điều khoản mua chịu của bạn chưa cho phép phương thức này.',
  },
  MODE_NOT_SUPPORTED: {
    message: 'Nhà cung cấp chưa hỗ trợ phương thức thanh toán này.',
  },
  DEPOSIT_ON_RECEIPT_NOT_ALLOWED: {
    message: 'Điều khoản mua chịu của bạn chưa cho phép đặt cọc.',
  },
};

export function describeBlockedReason(code: string): BlockedReasonDisplay {
  const found = BLOCKED_REASON_MAP[code];
  if (found) {
    return { code, ...found };
  }
  return { code, message: 'Phương thức thanh toán này hiện chưa dùng được.' };
}

export function getPaymentModeLabel(mode?: DebtPaymentMode | null): string {
  if (!mode) return 'Thanh toán toàn bộ';
  return PAYMENT_MODE_LABELS[mode]?.label ?? 'Phương thức thanh toán';
}

const ENTRY_LABELS: Record<string, string> = {
  AR_RECOGNIZED: 'Ghi nhận khoản nợ',
  AR_PAYMENT_APPLIED: 'Ghi nhận tiền đã trả',
  AR_PAYMENT_REVERSED: 'Hủy ghi nhận tiền đã trả',
  AR_ADJUSTMENT_INCREASE: 'Tăng số tiền còn nợ',
  AR_ADJUSTMENT_DECREASE: 'Giảm số tiền còn nợ',
  AR_VOIDED: 'Hủy khoản nợ',
  AP_RECOGNIZED: 'Ghi nhận khoản phải trả',
  AP_BUCKET_TRANSFER: 'Chuyển số tiền sang trạng thái khác',
  AP_ADJUSTMENT_INCREASE: 'Tăng khoản phải trả',
  AP_ADJUSTMENT_DECREASE: 'Giảm khoản phải trả',
  AP_PAYOUT_APPLIED: 'Ghi nhận tiền đã chuyển',
  AP_PAYOUT_REVERSED: 'Hủy ghi nhận tiền đã chuyển',
};

const REFERENCE_LABELS: Record<string, string> = {
  DELIVERY_ACCEPTANCE: 'Xác nhận nhận hàng',
  DEBT_PAYMENT: 'Thanh toán công nợ',
  DEBT_PAYMENT_REVERSAL: 'Hủy ghi nhận thanh toán',
  DEBT_ADJUSTMENT: 'Điều chỉnh công nợ',
  DEBT_HOLD: 'Tạm giữ tiền',
  DEBT_HOLD_RELEASE: 'Bỏ tạm giữ tiền',
  COLLECTION_LOT: 'Khoản tiền đã thu',
  SETTLEMENT: 'Kỳ đối soát',
  VENDOR_PAYOUT: 'Chuyển tiền cho nhà cung cấp',
  VENDOR_PAYOUT_REVERSAL: 'Hủy ghi nhận chuyển tiền',
};

const ADJUSTMENT_LABELS: Record<string, string> = {
  DISPUTE_GOODS_REDUCTION: 'Giảm tiền hàng sau xử lý khiếu nại',
  SHORT_DELIVERY: 'Giao thiếu hàng',
  QUALITY_DEFECT: 'Hàng không đạt chất lượng',
  VENDOR_FAULT: 'Lỗi từ nhà cung cấp',
  CARRIER_FAULT: 'Lỗi giao hàng',
  KAGGRI_POLICY: 'Theo chính sách Kaggri',
  SHIPPING_VARIANCE: 'Chênh lệch phí giao hàng',
  MANUAL_CORRECTION: 'Sửa sai sót',
};

const PROVIDER_LABELS: Record<string, string> = {
  MOCK: 'Thanh toán thử',
  PAYOS: 'PayOS',
  SEPAY: 'SePay',
};

export function describeDebtEntryType(type?: string | null): string {
  return ENTRY_LABELS[type ?? ''] ?? 'Biến động công nợ';
}

export function describeDebtReferenceType(type?: string | null): string {
  return REFERENCE_LABELS[type ?? ''] ?? 'Cập nhật công nợ';
}

export function describeDebtAdjustmentReason(code?: string | null): string {
  return ADJUSTMENT_LABELS[code ?? ''] ?? 'Điều chỉnh công nợ';
}

export function describeDebtPaymentProvider(provider?: string | null): string {
  return PROVIDER_LABELS[provider ?? ''] ?? 'Phương thức khác';
}

const MESSAGE_LABELS: Record<string, string> = {
  ...ENTRY_LABELS,
  ...REFERENCE_LABELS,
  ...ADJUSTMENT_LABELS,
  RECEIPT_BALANCE: 'Trả phần còn lại khi nhận hàng',
  DEBT_COLLECTION: 'Trả nợ',
  PAYMENT_FAILED: 'Thanh toán thất bại',
  MOCK_PAYMENT_DISABLED: 'Thanh toán thử hiện không khả dụng',
  POLICY_CHANGED: 'Điều khoản thanh toán đã thay đổi. Vui lòng chọn lại.',
  QUOTE_EXPIRED: 'Thông tin thanh toán đã hết hạn. Vui lòng tải lại.',
  FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.',
  UNAUTHORIZED: 'Vui lòng đăng nhập lại.',
  PROVIDER_STATUS_UNKNOWN: 'Đang xác minh thanh toán',
  PAYMENT_REVERSED: 'Đã hủy ghi nhận thanh toán',
  FINALIZED_UNPAID: 'Đã chốt, chờ chuyển tiền',
  PENDING_ELIGIBILITY: 'Chờ đủ điều kiện chi trả',
  AVAILABLE: 'Có thể chi trả',
  HELD: 'Đang tạm giữ',
  OPEN: 'Còn nợ',
  CLOSED: 'Đã tất toán',
  DRAFT: 'Bản nháp',
  UNDER_REVIEW: 'Đang xem xét',
  FINALIZED: 'Đã chốt',
  PAID: 'Đã thanh toán',
  PENDING: 'Đang chờ',
  SUCCEEDED: 'Thành công',
  FAILED: 'Thất bại',
  UNKNOWN: 'Đang xác minh',
  CANCELLED: 'Đã hủy',
  REVERSED: 'Đã hủy ghi nhận',
};

const MESSAGE_TERMS: Record<string, string> = {
  AR: 'khoản nợ', AP: 'khoản phải trả', SP: 'khoản chi cho nhà cung cấp',
  FIFO: 'theo thứ tự đến hạn', RESERVED: 'đang giữ chỗ', SANDBOX: 'thử nghiệm',
  BUYER: 'người mua', VENDOR: 'nhà cung cấp', ESCROW: 'khoản thanh toán', LEDGER: 'lịch sử công nợ',
};

export function formatDebtMessage(text?: string | null, fallback = 'Vui lòng kiểm tra và thử lại.'): string {
  const message = typeof text === 'string' ? text.trim() : '';
  if (!message) return fallback;
  if (/^[A-Z][A-Z_0-9]+$/.test(message)) {
    return MESSAGE_LABELS[message] ?? BLOCKED_REASON_MAP[message]?.message ?? fallback;
  }

  return message
    .replace(/Settlement Payable(?:\s*\(SP\))?/gi, 'khoản phải trả nhà cung cấp')
    .replace(/\b(?:collection\s*lot|collectionlot)\b/gi, 'khoản tiền đã thu')
    .replace(/\s+\((?:AR|AP|SP|FIFO|RESERVED|Sandbox|Ledger)\)/gi, '')
    .replace(/\b(?:AR|AP|SP|FIFO|RESERVED|Sandbox|Buyer|Vendor|Escrow|Ledger)\b/gi,
      (word) => MESSAGE_TERMS[word.toUpperCase()] ?? word)
    .replace(/\b([A-Z]{2,}(?:_[A-Z0-9]+)+|OPEN|CLOSED|PENDING|SUCCEEDED|FAILED|UNKNOWN|EXPIRED|REVERSED|HELD|AVAILABLE|DRAFT|FINALIZED|PAID|CANCELLED)\b/g,
      (code) => PAYMENT_MODE_LABELS[code as DebtPaymentMode]?.label.toLowerCase() ??
        MESSAGE_LABELS[code]?.toLowerCase() ?? 'trạng thái hiện tại')
    .replace(/\bB2B\b/gi, 'doanh nghiệp')
    .replace(/\bidempotency[- ]key\b/gi, 'mã yêu cầu')
    .replace(/(\d+)\s*(?:\.\.|[-–])\s*(\d+)\s*bps\b/gi, (_, min, max) =>
      `${(Number(min) / 100).toLocaleString('vi-VN')}%–${(Number(max) / 100).toLocaleString('vi-VN')}%`)
    .replace(/(\d+)\s*bps\b/gi, (_, value) => `${(Number(value) / 100).toLocaleString('vi-VN')}%`)
    .replace(/\bship\b/gi, 'giao hàng');
}

export function extractApiError(err: any, fallback = 'Đã xảy ra lỗi, vui lòng thử lại.'): {
  status?: number;
  code?: string;
  message: string;
} {
  const status = err?.status;
  const code = err?.error?.error?.code || err?.error?.code;
  const errorText = err?.error?.error?.message ?? err?.error?.message ??
    (status === undefined ? err?.message : undefined);
  const message = status === 0 ? 'Không kết nối được. Vui lòng thử lại.' : formatDebtMessage(errorText, fallback);
  return { status, code, message };
}

export function createIdempotencyKey(prefix = 'ktb'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
