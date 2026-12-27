import { isValidPhone, maskPhone, normalizePhone } from './phone';

describe('phone utils', () => {
  it('writes Vietnamese numbers in E.164 form', () => {
    expect(normalizePhone('0918892233')).toBe('+84918892233');
    expect(normalizePhone('0918 892 233')).toBe('+84918892233');
    expect(normalizePhone('0918.892.233')).toBe('+84918892233');
    expect(normalizePhone('+84918892233')).toBe('+84918892233');
  });

  it('accepts the numbers people usually type and rejects the rest', () => {
    expect(isValidPhone('0987654321')).toBe(true);
    expect(isValidPhone('+84987654321')).toBe(true);
    expect(isValidPhone('012')).toBe(false);
    expect(isValidPhone('')).toBe(false);
  });

  it('masks the middle digits', () => {
    expect(maskPhone('0918892233')).toBe('+84 91 •••• 233');
  });
});
