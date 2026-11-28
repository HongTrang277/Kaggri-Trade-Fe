export type DebtPaymentMode =
  | 'FULL_PAYMENT'
  | 'DEPOSIT_ON_RECEIPT'
  | 'PARTIAL_CREDIT'
  | 'FULL_CREDIT';

export type OrderFinancialStatus =
  | 'PENDING_AUTHORIZATION'
  | 'FINANCIAL_AUTHORIZED'
  | 'FINANCIAL_EXCEPTION'
  | 'CANCELLED';

export type CreditApplicationStatus = 'SUBMITTED' | 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED';

export type CreditAccountStatus =
  | 'NOT_APPLIED'
  | 'PENDING_ACCEPTANCE'
  | 'ACTIVE'
  | 'SUSPENDED'
  | 'EXPIRED';

export type DebtDueStatus = 'NOT_DUE' | 'DUE_TODAY' | 'OVERDUE' | 'SETTLED';
export type ReceivablePaymentStatus = 'UNPAID' | 'PARTIALLY_PAID' | 'PAID';
export type DebtRecordStatus = 'OPEN' | 'CLOSED' | 'VOIDED';
export type DebtPaymentPurpose = 'RECEIPT_BALANCE' | 'DEBT_COLLECTION';
export type DebtCollectionStrategy = 'SELECTED' | 'AUTO';
export type DebtPaymentStatus =
  | 'PENDING'
  | 'SUCCEEDED'
  | 'FAILED'
  | 'UNKNOWN'
  | 'EXPIRED'
  | 'REVERSED';

export type SettlementStatus =
  | 'DRAFT'
  | 'CALCULATED'
  | 'UNDER_REVIEW'
  | 'FINALIZED'
  | 'PAID'
  | 'RECONCILED';

export type PayoutStatus =
  | 'CREATED'
  | 'PROCESSING'
  | 'SUCCEEDED'
  | 'FAILED'
  | 'UNKNOWN'
  | 'CANCELLED'
  | 'REVERSED';

export type ExtensionRequestStatus = 'SUBMITTED' | 'APPROVED' | 'REJECTED';
export type DebtResponsibility = 'VENDOR' | 'KAGGRI' | 'CARRIER' | 'BUYER' | 'OTHER';
export type DebtAdjustmentReasonCode =
  | 'DISPUTE_GOODS_REDUCTION'
  | 'SHORT_DELIVERY'
  | 'QUALITY_DEFECT'
  | 'VENDOR_FAULT'
  | 'CARRIER_FAULT'
  | 'KAGGRI_POLICY'
  | 'SHIPPING_VARIANCE'
  | 'MANUAL_CORRECTION';

export interface DebtPaginationResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface CreditPolicySummary {
  id: string;
  versionNo: number;
  creditLimitVnd: number;
  minUpfrontBps: number;
  depositOnReceiptAllowed: boolean;
  minReceiptDepositBps: number;
  partialCreditAllowed: boolean;
  fullCreditAllowed: boolean;
  allowedModes: DebtPaymentMode[];
  termDays: number;
  dueAnchor: 'ACCEPTED_AT';
  effectiveFrom: string;
  effectiveTo: string | null;
  acceptedAt: string | null;
  overdueBlock: boolean;
  graceMinutes: number;
}

export interface BuyerCreditAccount {
  id: string | null;
  vendorId: string;
  vendorName: string | null;
  status: CreditAccountStatus;
  applicationStatus: CreditApplicationStatus | null;
  creditLimitVnd: number;
  outstandingAmountVnd: number;
  reservedAmountVnd: number;
  availableCreditVnd: number;
  overdueAmountVnd: number;
  policy: CreditPolicySummary | null;
  blockedReasons: string[];
  allowedActions: string[];
  version: number;
}

export interface CreditApplicationItem {
  id: string;
  buyerId: string;
  vendorId: string;
  requestedLimitVnd: number;
  purpose: string;
  verificationRef: string;
  status: CreditApplicationStatus;
  reviewedByUserId: string | null;
  reviewedAt: string | null;
  reviewReason: string | null;
  approvedPolicyId: string | null;
  approvedPolicy: CreditPolicySummary | null;
  version: number;
  createdAt: string;
  updatedAt: string;
  buyer?: {
    id: string;
    email: string;
    fullName: string;
    phone: string | null;
    accountStatus: string;
    buyerProfile?: {
      buyerType: string;
      companyName?: string | null;
      taxCode?: string | null;
    } | null;
  };
}

export interface CreditBudget {
  id: string;
  limitAmountVnd: number;
  enabled: boolean;
  platformExposureVnd: number;
  availableBudgetVnd: number;
  version: number;
  reason?: string | null;
  updatedAt: string;
}

export interface CheckoutPaymentOptionItem {
  mode: DebtPaymentMode;
  supported: boolean;
  eligible: boolean;
  blockedReasons: string[];
  minUpfrontBps: number;
  maxUpfrontBps: number;
  defaultUpfrontBps: number;
  upfrontGoodsVnd: number;
  shippingFeeVnd: number;
  payNowVnd: number;
  remainingGoodsVnd: number;
  dueLabel: string;
  policyVersionId: string | null;
  policyFingerprint: string;
}

export interface CheckoutVendorPaymentGroup {
  vendorGroupId: string;
  vendorId: string;
  vendorName: string;
  goodsAmountVnd: number;
  shippingFeeVnd: number;
  availableCreditVnd: number;
  options: CheckoutPaymentOptionItem[];
}

export interface CheckoutPaymentOptionsResponse {
  mockEnabled: boolean;
  payosEnabled: boolean;
  checkoutQuoteId: string;
  goodsAmountVnd: number;
  shippingFeeVnd: number;
  totalVnd: number;
  expiresAt: string;
  vendorGroups: CheckoutVendorPaymentGroup[];
}

export interface BuyerDebtSummary {
  byVendor: Array<{ vendorId: string; vendorName: string | null; outstandingAmount: number; availableCredit: number }>;
  creditLimit: number;
  reservedAmount: number;
  outstandingAmount: number;
  availableCredit: number;
  overdueAmount: number;
  dueNowAmount: number;
  paidThisMonth: number;
  blockedReasons: string[];
  asOf: string;
}

export interface ReceivableItem {
  id: string;
  buyerId: string;
  creditorVendorId: string;
  vendorName?: string | null;
  vendorOrderId: string;
  vendorOrderNumber?: string;
  parentOrderId?: string;
  acceptanceRef: string;
  policyVersionId: string;
  paymentMode: DebtPaymentMode;
  originalAmountVnd: number;
  paidAmountVnd: number;
  outstandingAmountVnd: number;
  disputedAmountVnd: number;
  collectableAmountVnd: number;
  pendingAllocationVnd?: number;
  recognizedAt: string;
  dueAt: string;
  originalDueAt: string;
  recordStatus: DebtRecordStatus;
  dueStatus: DebtDueStatus;
  paymentStatus: ReceivablePaymentStatus;
  version: number;
  allowedActions: string[];
  buyerSummary?: { id: string; fullName: string; email: string };
}

export interface ReceivableDetail extends ReceivableItem {
  orderSummary?: unknown;
  appliedPayments?: unknown[];
  adjustments?: unknown[];
  dueHistory?: Array<{
    id: string;
    oldDueAt: string;
    newDueAt: string;
    approvalRef: string;
    createdAt: string;
  }>;
  ledgerEntries?: DebtLedgerEntryItem[];
  pendingPayment?: DebtPaymentItem | null;
}

export interface DebtAllocationPreviewItem {
  receivableId: string;
  vendorOrderId: string;
  paymentMode: DebtPaymentMode;
  dueAt: string;
  outstandingAmountVnd: number;
  collectableAmountVnd: number;
  allocatedAmountVnd: number;
  remainingAfterVnd: number;
}

export interface DebtPaymentPreviewResponse {
  mockEnabled: boolean;
  payosEnabled: boolean;
  vendorId: string;
  quoteVersion: string;
  expiresAt: string;
  purpose: DebtPaymentPurpose;
  strategy: DebtCollectionStrategy;
  requestedAmountVnd: number;
  totalCollectableVnd: number;
  totalAllocatedVnd: number;
  allocations: DebtAllocationPreviewItem[];
}

export interface DebtPaymentItem {
  id: string;
  buyerId: string;
  purpose: DebtPaymentPurpose;
  strategy: DebtCollectionStrategy;
  provider: 'MOCK' | 'SEPAY' | 'PAYOS';
  providerReference: string | null;
  amountVnd: number;
  appliedAmountVnd: number;
  unappliedAmountVnd: number;
  currency: string;
  status: DebtPaymentStatus;
  checkoutUrl: string | null;
  failureReason: string | null;
  expiresAt: string | null;
  paidAt: string | null;
  createdAt: string;
  updatedAt: string;
  allocations: Array<{
    id: string;
    receivableId: string;
    amountVnd: number;
    status: string;
  }>;
  allowedActions: string[];
}

export interface ExtensionRequestItem {
  id: string;
  receivableId: string;
  requestedByUserId: string;
  requestedDueAt: string;
  reason: string;
  status: ExtensionRequestStatus;
  reviewedByUserId: string | null;
  reviewedAt: string | null;
  decisionReason: string | null;
  version: number;
  createdAt: string;
  receivable?: {
    id: string;
    vendorOrderId: string;
    dueAt: string;
    outstandingAmountVnd: number;
    recordStatus: DebtRecordStatus;
    vendorOrder?: { orderNumber: string };
    buyer?: { id: string; fullName: string; email: string };
  };
}

export interface DebtLedgerEntryItem {
  id: string;
  debtType: 'AR' | 'AP';
  receivableId: string | null;
  payableId: string | null;
  entryType: string;
  signedAmountVnd: number;
  fromBucket: string | null;
  toBucket: string | null;
  movementAmountVnd: number | null;
  referenceType: string;
  referenceId: string;
  effectiveAt: string;
  createdAt: string;
  reason: string | null;
}

export interface BuyerDebtStatement {
  format: 'json';
  from: string | null;
  to: string | null;
  openingBalanceVnd: number;
  createdVnd: number;
  increaseVnd: number;
  decreaseVnd: number;
  netPaidVnd: number;
  closingBalanceVnd: number;
  entries: DebtLedgerEntryItem[];
}

export interface VendorDebtSummary {
  totalUnpaid: number;
  pendingBalance: number;
  heldBalance: number;
  availableBalance: number;
  finalizedUnpaidBalance: number;
  overduePayable: number;
  paidThisMonth: number;
  nextSettlementDate: string | null;
  asOf: string;
}

export interface PayableItem {
  id: string;
  vendorId: string;
  vendorOrderId: string;
  vendorOrderNumber?: string;
  acceptanceRef: string;
  basisType: string;
  basisAmountVnd: number;
  originalAmountVnd: number;
  paidAmountVnd: number;
  outstandingAmountVnd: number;
  pendingAmountVnd: number;
  heldAmountVnd: number;
  availableAmountVnd: number;
  finalizedUnpaidAmountVnd: number;
  recognizedAt: string;
  eligibleAt: string | null;
  dueAt: string;
  status: string;
  version: number;
  allowedActions: string[];
  vendor?: { id: string; displayName: string | null };
  vendorOrder?: { orderNumber: string };
}

export interface DebtHoldItem {
  id: string;
  payableId: string;
  vendorId: string;
  disputeId: string;
  heldAmountVnd: number;
  remainingAmountVnd: number;
  sourceBucket: string;
  settlementItemId: string | null;
  status: string;
  reason: string;
  resolutionRef: string | null;
  createdAt: string;
  payable?: { vendorOrderId: string; vendorOrder?: { orderNumber: string } };
  vendor?: { id: string; displayName: string | null };
}

export interface VendorBankAccountItem {
  id: string;
  vendorId: string;
  bankName: string;
  accountHolder: string;
  maskedAccountNumber: string;
  accountLast4: string;
  isDefault: boolean;
  createdAt: string;
}

export interface SettlementItemSummary {
  id: string;
  vendorId: string;
  vendorDisplayName?: string | null;
  periodStart: string;
  periodEnd: string;
  status: SettlementStatus;
  currency: string;
  netPayableVnd: number;
  paidAmountVnd: number;
  heldAfterFinalizationVnd: number;
  remainingPayableVnd: number;
  revision: number;
  finalizedAt: string | null;
  snapshotHash: string | null;
  vendorConfirmedRevision: number | null;
  vendorDisputeReason: string | null;
  allowedActions: string[];
}

export interface SettlementDetail extends SettlementItemSummary {
  items: Array<{
    id: string;
    payableId: string;
    amountVnd: number;
    reservedAmountVnd: number;
    snapshotData: unknown;
  }>;
  payouts: VendorPayoutItem[];
  debtAgreements: Array<{
    id: string;
    documentId: string;
    type: 'G3_A' | 'G3_B' | 'G3_C';
    status: string;
    effectiveAt: string | null;
    reason: string | null;
  }>;
}

export interface VendorPayoutItem {
  id: string;
  settlementId: string;
  vendorId: string;
  amountVnd: number;
  status: PayoutStatus;
  externalReference: string | null;
  paidAt: string | null;
  failureReason: string | null;
  version: number;
  maskedBankAccount: string | null;
  bankName?: string | null;
  createdAt: string;
  allowedActions: string[];
}

export interface AdminDebtSummary {
  totalAR: number;
  totalAP: number;
  overdueAR: number;
  overdueAP: number;
  reservedCredit: number;
  platformExposure: number;
  creditBudgetLimit: number;
  creditBudgetAvailable: number;
  projectedCashFlow: Array<{
    period: string;
    expectedCollections: number;
    expectedPayouts: number;
    netForecast: number;
  }>;
  asOf: string;
}

export interface AgingReport {
  type: 'AR' | 'AP';
  asOf: string;
  buckets: Array<{
    key: string;
    label: string;
    amountVnd: number;
    count: number;
  }>;
  total: number;
  overdue: number;
}
