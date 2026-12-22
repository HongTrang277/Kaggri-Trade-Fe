import { describe, expect, it } from 'vitest';
import {
  CreditAccountStatus,
  DebtDueStatus,
  DebtPaymentMode,
  OrderFinancialStatus,
} from '../../../shared/models/debt.model';
import {
  CREDIT_ACCOUNT_STATUS_LABELS,
  DUE_STATUS_LABELS,
  FINANCIAL_STATUS_LABELS,
  PAYMENT_MODE_LABELS,
  createIdempotencyKey,
  describeDebtEntryType,
  describeDebtPaymentProvider,
  describeBlockedReason,
  extractApiError,
  formatDebtMessage,
  getPaymentModeLabel,
} from './debt-labels';

describe('debt-labels utils', () => {
  it('provides Vietnamese labels and badge classes for all DebtPaymentMode values', () => {
    const modes: DebtPaymentMode[] = [
      'FULL_PAYMENT',
      'DEPOSIT_ON_RECEIPT',
      'PARTIAL_CREDIT',
      'FULL_CREDIT',
    ];

    for (const mode of modes) {
      const entry = PAYMENT_MODE_LABELS[mode];
      expect(entry).toBeDefined();
      expect(entry.label.length).toBeGreaterThan(0);
      expect(entry.shortLabel.length).toBeGreaterThan(0);
      expect(entry.description.length).toBeGreaterThan(0);
      expect(entry.badgeClass.length).toBeGreaterThan(0);
    }

    expect(PAYMENT_MODE_LABELS.FULL_PAYMENT.label).toBe('Thanh toán toàn bộ');
    expect(PAYMENT_MODE_LABELS.DEPOSIT_ON_RECEIPT.label).toBe('Đặt cọc — trả phần còn lại khi nhận');
    expect(PAYMENT_MODE_LABELS.PARTIAL_CREDIT.label).toBe('Mua chịu một phần');
    expect(PAYMENT_MODE_LABELS.FULL_CREDIT.label).toBe('Mua chịu toàn bộ');

    expect(getPaymentModeLabel('DEPOSIT_ON_RECEIPT')).toBe('Đặt cọc — trả phần còn lại khi nhận');
    expect(getPaymentModeLabel(null)).toBe('Thanh toán toàn bộ');
    expect(getPaymentModeLabel(undefined)).toBe('Thanh toán toàn bộ');
  });

  it('provides Vietnamese labels for all OrderFinancialStatus, CreditAccountStatus, and DebtDueStatus values', () => {
    const financialStatuses: OrderFinancialStatus[] = [
      'PENDING_AUTHORIZATION',
      'FINANCIAL_AUTHORIZED',
      'FINANCIAL_EXCEPTION',
      'CANCELLED',
    ];
    for (const st of financialStatuses) {
      expect(FINANCIAL_STATUS_LABELS[st].label.length).toBeGreaterThan(0);
      expect(FINANCIAL_STATUS_LABELS[st].badgeClass.length).toBeGreaterThan(0);
    }
    expect(FINANCIAL_STATUS_LABELS.FINANCIAL_AUTHORIZED.label).toBe(
      'Đã xác nhận điều kiện thanh toán',
    );

    const accountStatuses: CreditAccountStatus[] = [
      'NOT_APPLIED',
      'PENDING_ACCEPTANCE',
      'ACTIVE',
      'SUSPENDED',
      'EXPIRED',
    ];
    for (const st of accountStatuses) {
      expect(CREDIT_ACCOUNT_STATUS_LABELS[st].label.length).toBeGreaterThan(0);
      expect(CREDIT_ACCOUNT_STATUS_LABELS[st].badgeClass.length).toBeGreaterThan(0);
    }
    expect(CREDIT_ACCOUNT_STATUS_LABELS.ACTIVE.label).toBe('Đang hoạt động');
    expect(CREDIT_ACCOUNT_STATUS_LABELS.SUSPENDED.label).toBe('Đang tạm khóa');

    const dueStatuses: DebtDueStatus[] = ['NOT_DUE', 'DUE_TODAY', 'OVERDUE', 'SETTLED'];
    for (const st of dueStatuses) {
      expect(DUE_STATUS_LABELS[st].label.length).toBeGreaterThan(0);
      expect(DUE_STATUS_LABELS[st].badgeClass.length).toBeGreaterThan(0);
    }
    expect(DUE_STATUS_LABELS.OVERDUE.label).toBe('Quá hạn');
    expect(DUE_STATUS_LABELS.SETTLED.label).toBe('Đã tất toán');
  });

  it('formats blocked reasons including BE codes (CREDIT_SUSPENDED, POLICY_NOT_EFFECTIVE, OVERDUE_DEBT, etc.)', () => {
    const knownCodes = [
      'CREDIT_NOT_APPROVED',
      'POLICY_NOT_ACCEPTED',
      'CREDIT_SUSPENDED',
      'CREDIT_ACCOUNT_SUSPENDED',
      'CREDIT_ACCOUNT_EXPIRED',
      'POLICY_NOT_EFFECTIVE',
      'OVERDUE_DEBT',
      'CREDIT_LIMIT_EXCEEDED',
      'PLATFORM_BUDGET_EXCEEDED',
      'MODE_NOT_ALLOWED',
      'DEPOSIT_ON_RECEIPT_NOT_ALLOWED',
    ];

    for (const code of knownCodes) {
      const display = describeBlockedReason(code);
      expect(display.code).toBe(code);
      expect(display.message).not.toBe(code);
      expect(display.message.length).toBeGreaterThan(5);
    }

    expect(describeBlockedReason('CREDIT_SUSPENDED').actionRoute).toBe('/buyer/debts');
    expect(describeBlockedReason('OVERDUE_DEBT').actionLabel).toBe('Thanh toán công nợ');
    expect(describeBlockedReason('UNKNOWN_CODE_XYZ')).toEqual({
      code: 'UNKNOWN_CODE_XYZ',
      message: 'Phương thức thanh toán này hiện chưa dùng được.',
    });
  });

  it('shows readable payment and ledger labels without exposing internal codes', () => {
    expect(describeDebtPaymentProvider('MOCK')).toBe('Thanh toán thử');
    expect(describeDebtEntryType('AR_PAYMENT_APPLIED')).toBe('Ghi nhận tiền đã trả');
    expect(formatDebtMessage('Ghi nhận AR khi nghiệm thu đơn PO-123')).toBe(
      'Ghi nhận khoản nợ khi nghiệm thu đơn PO-123',
    );
    expect(formatDebtMessage('MOCK_PAYMENT_DISABLED')).toBe('Thanh toán thử hiện không khả dụng');
  });

  it('extracts API error shapes (nested NestJS envelope, flat error, Error.message, fallback) and creates idempotency keys', () => {
    expect(
      extractApiError({
        status: 409,
        error: { error: { code: 'CREDIT_LIMIT_EXCEEDED', message: 'Vượt hạn mức' } },
      }),
    ).toEqual({
      status: 409,
      code: 'CREDIT_LIMIT_EXCEEDED',
      message: 'Vượt hạn mức',
    });

    expect(
      extractApiError({
        status: 403,
        error: { code: 'FORBIDDEN', message: 'Không có quyền' },
      }),
    ).toEqual({
      status: 403,
      code: 'FORBIDDEN',
      message: 'Không có quyền',
    });

    expect(extractApiError({ status: 500, message: 'Network down' })).toEqual({
      status: 500,
      code: undefined,
      message: 'Đã xảy ra lỗi, vui lòng thử lại.',
    });

    expect(extractApiError({}, 'Lỗi mặc định')).toEqual({
      status: undefined,
      code: undefined,
      message: 'Lỗi mặc định',
    });

    const key1 = createIdempotencyKey('test');
    const key2 = createIdempotencyKey('test');
    expect(key1.length).toBeGreaterThan(8);
    expect(key1).not.toBe(key2);
  });
});
