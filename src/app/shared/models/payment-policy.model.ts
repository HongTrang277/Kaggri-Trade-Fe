interface PaymentPolicyTerms {
  receiptDepositMinBps: number | null;
  partialCreditEnabled: boolean | null;
  partialMinUpfrontBps: number | null;
  partialMaxTermDays: number | null;
  fullCreditEnabled: boolean | null;
  fullMaxTermDays: number | null;
}

export interface StorePaymentPolicy extends PaymentPolicyTerms {
  /** 0 khi cửa hàng chưa lưu chính sách nào. */
  versionNo: number;
}

export interface ProductPaymentPolicy {
  storePolicy: StorePaymentPolicy;
  /** null khi sản phẩm chưa được tạo. */
  productPolicy: (StorePaymentPolicy & { inheritanceMode: 'INHERIT' | 'OVERRIDE' }) | null;
}

/** Trạng thái form chính sách thanh toán, dùng chung cho trang cửa hàng, trang sản phẩm và trang đăng bán. */
export class PaymentPolicyDraft {
  store: StorePaymentPolicy | null = null;
  inheritanceMode: 'INHERIT' | 'OVERRIDE' = 'INHERIT';
  version = 0;
  depositPercent: number | null = null;
  partialEnabled = false;
  partialPercent: number | null = null;
  partialDays: number | null = null;
  fullEnabled = false;
  fullDays: number | null = null;
  private savedPayload = '';

  constructor(readonly forProduct: boolean) {}

  get inherited(): boolean {
    return this.forProduct && this.inheritanceMode === 'INHERIT';
  }

  get changed(): boolean {
    return JSON.stringify(this.payload()) !== this.savedPayload;
  }

  apply(data: StorePaymentPolicy | ProductPaymentPolicy): void {
    const product = 'storePolicy' in data ? data.productPolicy : null;
    const store = 'storePolicy' in data ? data.storePolicy : data;
    this.store = store;
    this.inheritanceMode = product?.inheritanceMode ?? 'INHERIT';
    this.version = this.forProduct ? (product?.versionNo ?? 0) : store.versionNo;
    this.depositPercent = (product?.receiptDepositMinBps ?? store.receiptDepositMinBps ?? 0) / 100;
    this.partialEnabled = (product?.partialCreditEnabled ?? store.partialCreditEnabled) === true && store.partialCreditEnabled === true;
    this.partialPercent = (product?.partialMinUpfrontBps ?? store.partialMinUpfrontBps ?? 0) / 100;
    this.partialDays = product?.partialMaxTermDays ?? store.partialMaxTermDays;
    this.fullEnabled = (product?.fullCreditEnabled ?? store.fullCreditEnabled) === true && store.fullCreditEnabled === true;
    this.fullDays = product?.fullMaxTermDays ?? store.fullMaxTermDays;
    this.savedPayload = JSON.stringify(this.payload());
  }

  payload() {
    return {
      expectedVersion: this.version,
      ...(this.forProduct ? { inheritanceMode: this.inheritanceMode } : {}),
      ...(!this.inherited ? {
        receiptDepositMinBps: Math.round(Number(this.depositPercent) * 100),
        partialCreditEnabled: this.partialEnabled,
        ...(this.partialEnabled ? {
          partialMinUpfrontBps: Math.round(Number(this.partialPercent) * 100),
          partialMaxTermDays: this.partialDays,
        } : {}),
        fullCreditEnabled: this.fullEnabled,
        ...(this.fullEnabled ? { fullMaxTermDays: this.fullDays } : {}),
      } : {}),
    };
  }
}
