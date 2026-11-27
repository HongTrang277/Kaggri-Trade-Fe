import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import {
  AdminDebtSummary,
  AgingReport,
  BuyerCreditAccount,
  BuyerDebtStatement,
  BuyerDebtSummary,
  CheckoutPaymentOptionsResponse,
  CreditApplicationItem,
  CreditBudget,
  DebtAdjustmentReasonCode,
  DebtCollectionStrategy,
  DebtHoldItem,
  DebtLedgerEntryItem,
  DebtPaginationResult,
  DebtPaymentItem,
  DebtPaymentPreviewResponse,
  DebtPaymentPurpose,
  DebtPaymentStatus,
  DebtResponsibility,
  ExtensionRequestItem,
  PayableItem,
  ReceivableDetail,
  ReceivableItem,
  SettlementDetail,
  SettlementItemSummary,
  VendorBankAccountItem,
  VendorDebtSummary,
  VendorPayoutItem,
} from '../../shared/models/debt.model';

function makeIdempotencyKey(prefix = 'debt'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function buildParams(query?: Record<string, string | number | boolean | undefined | null>): HttpParams {
  let params = new HttpParams();
  if (!query) return params;
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== null && v !== '') {
      params = params.set(k, String(v));
    }
  }
  return params;
}

@Injectable({ providedIn: 'root' })
export class DebtApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;

  // ==============================================================
  // 1. BUYER CREDIT & CHECKOUT OPTIONS
  // ==============================================================

  getBuyerCreditAccount(): Observable<BuyerCreditAccount> {
    return this.http
      .get<ApiResponse<BuyerCreditAccount>>(`${this.baseUrl}/buyer/credit-account`)
      .pipe(map((r) => r.data));
  }

  applyForCredit(payload: {
    requestedLimitVnd: number;
    purpose: string;
    verificationRef: string;
  }): Observable<CreditApplicationItem> {
    return this.http
      .post<ApiResponse<CreditApplicationItem>>(
        `${this.baseUrl}/buyer/credit-applications`,
        payload,
      )
      .pipe(map((r) => r.data));
  }

  listBuyerCreditApplications(): Observable<CreditApplicationItem[]> {
    return this.http
      .get<ApiResponse<CreditApplicationItem[]>>(`${this.baseUrl}/buyer/credit-applications`)
      .pipe(map((r) => r.data));
  }

  getBuyerCreditApplication(id: string): Observable<CreditApplicationItem> {
    return this.http
      .get<ApiResponse<CreditApplicationItem>>(`${this.baseUrl}/buyer/credit-applications/${id}`)
      .pipe(map((r) => r.data));
  }

  acceptCreditPolicy(payload: {
    policyVersionId: string;
    version: number;
    accepted: true;
  }): Observable<BuyerCreditAccount> {
    return this.http
      .post<ApiResponse<BuyerCreditAccount>>(
        `${this.baseUrl}/buyer/credit-account/accept`,
        payload,
      )
      .pipe(map((r) => r.data));
  }

  getCheckoutPaymentOptions(checkoutQuoteId: string): Observable<CheckoutPaymentOptionsResponse> {
    return this.http
      .post<ApiResponse<CheckoutPaymentOptionsResponse>>(
        `${this.baseUrl}/buyer/checkout/payment-options`,
        { checkoutQuoteId },
      )
      .pipe(map((r) => r.data));
  }

  // ==============================================================
  // 2. BUYER DEBTS, PAYMENTS, EXTENSIONS, STATEMENTS
  // ==============================================================

  getBuyerDebtsSummary(): Observable<BuyerDebtSummary> {
    return this.http
      .get<ApiResponse<BuyerDebtSummary>>(`${this.baseUrl}/buyer/debts/summary`)
      .pipe(map((r) => r.data));
  }

  listBuyerDebts(query?: {
    dueStatus?: string;
    paymentStatus?: string;
    status?: string;
    vendorOrderId?: string;
    page?: number;
    limit?: number;
  }): Observable<DebtPaginationResult<ReceivableItem>> {
    return this.http
      .get<ApiResponse<DebtPaginationResult<ReceivableItem>>>(`${this.baseUrl}/buyer/debts`, {
        params: buildParams(query),
      })
      .pipe(map((r) => r.data));
  }

  getBuyerDebtDetail(id: string): Observable<ReceivableDetail> {
    return this.http
      .get<ApiResponse<ReceivableDetail>>(`${this.baseUrl}/buyer/debts/${id}`)
      .pipe(map((r) => r.data));
  }

  previewDebtPayment(payload: {
    purpose: DebtPaymentPurpose;
    strategy: DebtCollectionStrategy;
    amountVnd: number;
    receivableIds?: string[];
    allocations?: Array<{ receivableId: string; amountVnd: number }>;
  }): Observable<DebtPaymentPreviewResponse> {
    return this.http
      .post<ApiResponse<DebtPaymentPreviewResponse>>(
        `${this.baseUrl}/buyer/debt-payments/preview`,
        payload,
      )
      .pipe(map((r) => r.data));
  }

  createDebtPayment(
    payload: {
      purpose: DebtPaymentPurpose;
      strategy: DebtCollectionStrategy;
      amountVnd: number;
      receivableIds?: string[];
      allocations?: Array<{ receivableId: string; amountVnd: number }>;
      provider?: 'MOCK' | 'PAYOS';
    },
    idempotencyKey?: string,
  ): Observable<DebtPaymentItem> {
    return this.http
      .post<ApiResponse<DebtPaymentItem>>(`${this.baseUrl}/buyer/debt-payments`, payload, {
        headers: { 'Idempotency-Key': idempotencyKey || makeIdempotencyKey('debt-pay') },
      })
      .pipe(map((r) => r.data));
  }

  listBuyerDebtPayments(query?: {
    status?: DebtPaymentStatus;
    page?: number;
    limit?: number;
  }): Observable<DebtPaginationResult<DebtPaymentItem>> {
    return this.http
      .get<ApiResponse<DebtPaginationResult<DebtPaymentItem>>>(
        `${this.baseUrl}/buyer/debt-payments`,
        { params: buildParams(query) },
      )
      .pipe(map((r) => r.data));
  }

  getBuyerDebtPaymentDetail(id: string): Observable<DebtPaymentItem> {
    return this.http
      .get<ApiResponse<DebtPaymentItem>>(`${this.baseUrl}/buyer/debt-payments/${id}`)
      .pipe(map((r) => r.data));
  }

  requestExtension(
    receivableId: string,
    payload: { requestedDueAt: string; reason: string; version: number },
  ): Observable<ExtensionRequestItem> {
    return this.http
      .post<ApiResponse<ExtensionRequestItem>>(
        `${this.baseUrl}/buyer/debts/${receivableId}/extension-requests`,
        payload,
      )
      .pipe(map((r) => r.data));
  }

  listBuyerExtensions(): Observable<ExtensionRequestItem[]> {
    return this.http
      .get<ApiResponse<ExtensionRequestItem[]>>(`${this.baseUrl}/buyer/extension-requests`)
      .pipe(map((r) => r.data));
  }

  getBuyerStatement(query?: { from?: string; to?: string }): Observable<BuyerDebtStatement> {
    return this.http
      .get<ApiResponse<BuyerDebtStatement>>(`${this.baseUrl}/buyer/debt-statements`, {
        params: buildParams({ ...query, format: 'json' }),
      })
      .pipe(map((r) => r.data));
  }

  downloadBuyerStatementCsv(query?: { from?: string; to?: string }): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/buyer/debt-statements`, {
      params: buildParams({ ...query, format: 'csv' }),
      responseType: 'blob',
    });
  }

  // ==============================================================
  // 3. VENDOR AP, HOLDS, BANK ACCOUNTS, SETTLEMENTS, PAYOUTS
  // ==============================================================

  getVendorDebtsSummary(): Observable<VendorDebtSummary> {
    return this.http
      .get<ApiResponse<VendorDebtSummary>>(`${this.baseUrl}/vendor/debts/summary`)
      .pipe(map((r) => r.data));
  }

  listVendorLedger(query?: {
    from?: string;
    to?: string;
    type?: string;
    vendorOrderId?: string;
    page?: number;
    limit?: number;
  }): Observable<DebtPaginationResult<DebtLedgerEntryItem>> {
    return this.http
      .get<ApiResponse<DebtPaginationResult<DebtLedgerEntryItem>>>(
        `${this.baseUrl}/vendor/debts/ledger`,
        { params: buildParams(query) },
      )
      .pipe(map((r) => r.data));
  }

  listVendorHolds(): Observable<DebtHoldItem[]> {
    return this.http
      .get<ApiResponse<DebtHoldItem[]>>(`${this.baseUrl}/vendor/debts/holds`)
      .pipe(map((r) => r.data));
  }

  listVendorPayables(query?: {
    status?: string;
    page?: number;
    limit?: number;
  }): Observable<DebtPaginationResult<PayableItem>> {
    return this.http
      .get<ApiResponse<DebtPaginationResult<PayableItem>>>(
        `${this.baseUrl}/vendor/debts/payables`,
        { params: buildParams(query) },
      )
      .pipe(map((r) => r.data));
  }

  listVendorBankAccounts(): Observable<VendorBankAccountItem[]> {
    return this.http
      .get<ApiResponse<VendorBankAccountItem[]>>(`${this.baseUrl}/vendor/bank-accounts`)
      .pipe(map((r) => r.data));
  }

  createVendorBankAccount(payload: {
    bankName: string;
    accountHolder: string;
    accountNumber: string;
    isDefault?: boolean;
  }): Observable<VendorBankAccountItem> {
    return this.http
      .post<ApiResponse<VendorBankAccountItem>>(`${this.baseUrl}/vendor/bank-accounts`, payload)
      .pipe(map((r) => r.data));
  }

  listVendorSettlements(query?: {
    status?: string;
    page?: number;
    limit?: number;
  }): Observable<DebtPaginationResult<SettlementItemSummary>> {
    return this.http
      .get<ApiResponse<DebtPaginationResult<SettlementItemSummary>>>(
        `${this.baseUrl}/vendor/settlements`,
        { params: buildParams(query) },
      )
      .pipe(map((r) => r.data));
  }

  getVendorSettlementDetail(id: string): Observable<SettlementDetail> {
    return this.http
      .get<ApiResponse<SettlementDetail>>(`${this.baseUrl}/vendor/settlements/${id}`)
      .pipe(map((r) => r.data));
  }

  confirmVendorSettlement(id: string, revision: number): Observable<SettlementDetail> {
    return this.http
      .post<ApiResponse<SettlementDetail>>(`${this.baseUrl}/vendor/settlements/${id}/confirm`, {
        revision,
      })
      .pipe(map((r) => r.data));
  }

  disputeVendorSettlement(
    id: string,
    payload: { revision: number; reason: string; itemIds?: string[] },
  ): Observable<SettlementDetail> {
    return this.http
      .post<ApiResponse<SettlementDetail>>(
        `${this.baseUrl}/vendor/settlements/${id}/dispute`,
        payload,
      )
      .pipe(map((r) => r.data));
  }

  listVendorPayouts(query?: {
    status?: string;
    page?: number;
    limit?: number;
  }): Observable<DebtPaginationResult<VendorPayoutItem>> {
    return this.http
      .get<ApiResponse<DebtPaginationResult<VendorPayoutItem>>>(
        `${this.baseUrl}/vendor/payouts`,
        { params: buildParams(query) },
      )
      .pipe(map((r) => r.data));
  }

  // ==============================================================
  // 4. ADMIN CREDIT, BUDGET, AR/AP, HOLDS, ADJUSTMENTS, SETTLEMENTS, PAYOUTS, REPORTS
  // ==============================================================

  listAdminCreditApplications(query?: {
    status?: string;
    page?: number;
    limit?: number;
  }): Observable<DebtPaginationResult<CreditApplicationItem>> {
    return this.http
      .get<ApiResponse<DebtPaginationResult<CreditApplicationItem>>>(
        `${this.baseUrl}/admin/credit-applications`,
        { params: buildParams(query) },
      )
      .pipe(map((r) => r.data));
  }

  getAdminCreditApplicationDetail(id: string): Observable<any> {
    return this.http
      .get<ApiResponse<any>>(`${this.baseUrl}/admin/credit-applications/${id}`)
      .pipe(map((r) => r.data));
  }

  approveCreditApplication(
    id: string,
    payload: {
      version: number;
      creditLimitVnd: number;
      minUpfrontBps: number;
      depositOnReceiptAllowed: boolean;
      minReceiptDepositBps: number;
      partialCreditAllowed: boolean;
      fullCreditAllowed: boolean;
      termDays: number;
      effectiveFrom: string;
      effectiveTo?: string;
      overdueBlock: boolean;
      graceMinutes: number;
      reason?: string;
    },
  ): Observable<any> {
    return this.http
      .post<ApiResponse<any>>(`${this.baseUrl}/admin/credit-applications/${id}/approve`, payload)
      .pipe(map((r) => r.data));
  }

  rejectCreditApplication(
    id: string,
    payload: { version: number; reason: string },
  ): Observable<any> {
    return this.http
      .post<ApiResponse<any>>(`${this.baseUrl}/admin/credit-applications/${id}/reject`, payload)
      .pipe(map((r) => r.data));
  }

  listAdminCreditAccounts(query?: {
    status?: string;
    buyerId?: string;
    page?: number;
    limit?: number;
  }): Observable<DebtPaginationResult<any>> {
    return this.http
      .get<ApiResponse<DebtPaginationResult<any>>>(`${this.baseUrl}/admin/credit-accounts`, {
        params: buildParams(query),
      })
      .pipe(map((r) => r.data));
  }

  getAdminCreditAccountDetail(id: string): Observable<any> {
    return this.http
      .get<ApiResponse<any>>(`${this.baseUrl}/admin/credit-accounts/${id}`)
      .pipe(map((r) => r.data));
  }

  updateAdminCreditAccount(
    id: string,
    payload: { version: number; action: 'SUSPEND' | 'REACTIVATE' | 'NEW_POLICY'; reason: string; policy?: any },
  ): Observable<any> {
    return this.http
      .patch<ApiResponse<any>>(`${this.baseUrl}/admin/credit-accounts/${id}`, payload)
      .pipe(map((r) => r.data));
  }

  getAdminCreditBudget(): Observable<CreditBudget> {
    return this.http
      .get<ApiResponse<CreditBudget>>(`${this.baseUrl}/admin/credit-budget`)
      .pipe(map((r) => r.data));
  }

  updateAdminCreditBudget(payload: {
    version: number;
    limitAmountVnd: number;
    enabled: boolean;
    reason: string;
  }): Observable<CreditBudget> {
    return this.http
      .patch<ApiResponse<CreditBudget>>(`${this.baseUrl}/admin/credit-budget`, payload)
      .pipe(map((r) => r.data));
  }

  getAdminDebtsSummary(): Observable<AdminDebtSummary> {
    return this.http
      .get<ApiResponse<AdminDebtSummary>>(`${this.baseUrl}/admin/debts/summary`)
      .pipe(map((r) => r.data));
  }

  getAdminDebtAging(type: 'AR' | 'AP'): Observable<AgingReport> {
    return this.http
      .get<ApiResponse<AgingReport>>(`${this.baseUrl}/admin/debts/aging`, {
        params: buildParams({ type }),
      })
      .pipe(map((r) => r.data));
  }

  listAdminReceivables(query?: {
    buyerId?: string;
    dueStatus?: string;
    paymentStatus?: string;
    status?: string;
    page?: number;
    limit?: number;
  }): Observable<DebtPaginationResult<ReceivableItem>> {
    return this.http
      .get<ApiResponse<DebtPaginationResult<ReceivableItem>>>(
        `${this.baseUrl}/admin/debts/receivables`,
        { params: buildParams(query) },
      )
      .pipe(map((r) => r.data));
  }

  getAdminReceivableDetail(id: string): Observable<ReceivableDetail> {
    return this.http
      .get<ApiResponse<ReceivableDetail>>(`${this.baseUrl}/admin/debts/receivables/${id}`)
      .pipe(map((r) => r.data));
  }

  listAdminPayables(query?: {
    vendorId?: string;
    status?: string;
    page?: number;
    limit?: number;
  }): Observable<DebtPaginationResult<PayableItem>> {
    return this.http
      .get<ApiResponse<DebtPaginationResult<PayableItem>>>(
        `${this.baseUrl}/admin/debts/payables`,
        { params: buildParams(query) },
      )
      .pipe(map((r) => r.data));
  }

  getAdminPayableDetail(id: string): Observable<any> {
    return this.http
      .get<ApiResponse<any>>(`${this.baseUrl}/admin/debts/payables/${id}`)
      .pipe(map((r) => r.data));
  }

  listAdminHolds(query?: {
    vendorId?: string;
    status?: string;
    page?: number;
    limit?: number;
  }): Observable<DebtPaginationResult<DebtHoldItem>> {
    return this.http
      .get<ApiResponse<DebtPaginationResult<DebtHoldItem>>>(`${this.baseUrl}/admin/debts/holds`, {
        params: buildParams(query),
      })
      .pipe(map((r) => r.data));
  }

  createAdminHold(payload: {
    payableId: string;
    disputeId: string;
    heldAmountVnd: number;
    reason: string;
  }): Observable<DebtHoldItem> {
    return this.http
      .post<ApiResponse<DebtHoldItem>>(`${this.baseUrl}/admin/debts/holds`, payload)
      .pipe(map((r) => r.data));
  }

  applyAdminAdjustment(payload: {
    obligationType: 'AR' | 'AP';
    obligationId: string;
    decisionRef: string;
    reasonCode: DebtAdjustmentReasonCode;
    responsibility: DebtResponsibility;
    signedAmountVnd: number;
    reason: string;
    version: number;
    holdId?: string;
    createRefundIfOverpaid?: boolean;
  }): Observable<any> {
    return this.http
      .post<ApiResponse<any>>(`${this.baseUrl}/admin/debt-adjustments`, payload)
      .pipe(map((r) => r.data));
  }

  listAdminExtensions(query?: {
    status?: string;
    page?: number;
    limit?: number;
  }): Observable<DebtPaginationResult<ExtensionRequestItem>> {
    return this.http
      .get<ApiResponse<DebtPaginationResult<ExtensionRequestItem>>>(
        `${this.baseUrl}/admin/extension-requests`,
        { params: buildParams(query) },
      )
      .pipe(map((r) => r.data));
  }

  approveAdminExtension(
    id: string,
    payload: { version: number; reason: string; newDueAt?: string },
  ): Observable<any> {
    return this.http
      .post<ApiResponse<any>>(`${this.baseUrl}/admin/extension-requests/${id}/approve`, payload)
      .pipe(map((r) => r.data));
  }

  rejectAdminExtension(
    id: string,
    payload: { version: number; reason: string },
  ): Observable<any> {
    return this.http
      .post<ApiResponse<any>>(`${this.baseUrl}/admin/extension-requests/${id}/reject`, payload)
      .pipe(map((r) => r.data));
  }

  listAdminSettlements(query?: {
    vendorId?: string;
    status?: string;
    page?: number;
    limit?: number;
  }): Observable<DebtPaginationResult<SettlementItemSummary>> {
    return this.http
      .get<ApiResponse<DebtPaginationResult<SettlementItemSummary>>>(
        `${this.baseUrl}/admin/settlements`,
        { params: buildParams(query) },
      )
      .pipe(map((r) => r.data));
  }

  createAdminSettlement(payload: {
    vendorId: string;
    periodStart: string;
    periodEnd: string;
  }): Observable<SettlementItemSummary> {
    return this.http
      .post<ApiResponse<SettlementItemSummary>>(`${this.baseUrl}/admin/settlements`, payload)
      .pipe(map((r) => r.data));
  }

  getAdminSettlementDetail(id: string): Observable<SettlementDetail> {
    return this.http
      .get<ApiResponse<SettlementDetail>>(`${this.baseUrl}/admin/settlements/${id}`)
      .pipe(map((r) => r.data));
  }

  calculateAdminSettlement(id: string, revision: number): Observable<SettlementDetail> {
    return this.http
      .post<ApiResponse<SettlementDetail>>(`${this.baseUrl}/admin/settlements/${id}/calculate`, {
        revision,
      })
      .pipe(map((r) => r.data));
  }

  finalizeAdminSettlement(id: string, revision: number): Observable<SettlementDetail> {
    return this.http
      .post<ApiResponse<SettlementDetail>>(`${this.baseUrl}/admin/settlements/${id}/finalize`, {
        revision,
      })
      .pipe(map((r) => r.data));
  }

  initiateAdminPayout(
    settlementId: string,
    payload: { revision: number; amountVnd?: number; bankAccountId?: string },
    idempotencyKey?: string,
  ): Observable<VendorPayoutItem> {
    return this.http
      .post<ApiResponse<VendorPayoutItem>>(
        `${this.baseUrl}/admin/settlements/${settlementId}/payout`,
        payload,
        { headers: { 'Idempotency-Key': idempotencyKey || makeIdempotencyKey('payout') } },
      )
      .pipe(map((r) => r.data));
  }

  createAdminDebtAgreement(
    settlementId: string,
    payload: { revision: number; type: 'G3_A' | 'G3_B' | 'G3_C'; reason: string },
  ): Observable<any> {
    return this.http
      .post<ApiResponse<any>>(
        `${this.baseUrl}/admin/settlements/${settlementId}/agreement`,
        payload,
      )
      .pipe(map((r) => r.data));
  }

  listAdminPayouts(query?: {
    vendorId?: string;
    status?: string;
    page?: number;
    limit?: number;
  }): Observable<DebtPaginationResult<VendorPayoutItem>> {
    return this.http
      .get<ApiResponse<DebtPaginationResult<VendorPayoutItem>>>(`${this.baseUrl}/admin/payouts`, {
        params: buildParams(query),
      })
      .pipe(map((r) => r.data));
  }

  reconcileAdminPayout(
    id: string,
    payload: {
      version: number;
      outcome: 'SUCCEEDED' | 'FAILED' | 'REVERSED';
      reason: string;
      externalReference?: string;
    },
  ): Observable<VendorPayoutItem> {
    return this.http
      .post<ApiResponse<VendorPayoutItem>>(`${this.baseUrl}/admin/payouts/${id}/reconcile`, payload)
      .pipe(map((r) => r.data));
  }

  downloadAdminDebtsExport(type: 'AR' | 'AP', query?: { from?: string; to?: string }): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/admin/debts/export`, {
      params: buildParams({ type, ...query, format: 'csv' }),
      responseType: 'blob',
    });
  }

  // ==============================================================
  // 5. DEV SANDBOX SIMULATION
  // ==============================================================

  resolveMockDebtPayment(
    paymentId: string,
    outcome: 'SUCCEEDED' | 'FAILED' | 'UNKNOWN' | 'REVERSED',
    reason?: string,
  ): Observable<DebtPaymentItem> {
    return this.http
      .post<ApiResponse<DebtPaymentItem>>(
        `${this.baseUrl}/dev/mock-debt-payments/${paymentId}/resolve`,
        { outcome, reason },
      )
      .pipe(map((r) => r.data));
  }
}
