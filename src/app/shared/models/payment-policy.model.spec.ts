import { describe, expect, it } from 'vitest';
import { PaymentPolicyDraft, StorePaymentPolicy } from './payment-policy.model';
import { buildPriceTiers } from './product.model';

const store: StorePaymentPolicy = {
  versionNo: 3,
  receiptDepositMinBps: 2000,
  partialCreditEnabled: true,
  partialMinUpfrontBps: 3000,
  partialMaxTermDays: 30,
  fullCreditEnabled: false,
  fullMaxTermDays: null,
};

describe('PaymentPolicyDraft', () => {
  it('sản phẩm mới kế thừa cửa hàng và chưa có gì phải lưu', () => {
    const draft = new PaymentPolicyDraft(true);
    draft.apply({ storePolicy: store, productPolicy: null });

    expect(draft.inherited).toBe(true);
    expect(draft.changed).toBe(false);
    expect(draft.payload()).toEqual({ expectedVersion: 0, inheritanceMode: 'INHERIT' });
  });

  it('điều chỉnh riêng bắt đầu từ điều kiện của cửa hàng', () => {
    const draft = new PaymentPolicyDraft(true);
    draft.apply({ storePolicy: store, productPolicy: null });
    draft.inheritanceMode = 'OVERRIDE';
    draft.depositPercent = 60;

    expect(draft.changed).toBe(true);
    expect(draft.payload()).toEqual({
      expectedVersion: 0,
      inheritanceMode: 'OVERRIDE',
      receiptDepositMinBps: 6000,
      partialCreditEnabled: true,
      partialMinUpfrontBps: 3000,
      partialMaxTermDays: 30,
      fullCreditEnabled: false,
    });
  });
});

describe('buildPriceTiers', () => {
  it('nối đơn giá gốc với các khung nhà cung cấp khai báo', () => {
    expect(buildPriceTiers(5, 30000, [{ minQuantity: 50, unitPriceVnd: 27000 }])).toEqual([
      { minQty: 5, maxQty: 50, unitPrice: 30000 },
      { minQty: 50, maxQty: null, unitPrice: 27000 },
    ]);
    expect(buildPriceTiers(5, 30000, null)).toEqual([{ minQty: 5, maxQty: null, unitPrice: 30000 }]);
  });
});
