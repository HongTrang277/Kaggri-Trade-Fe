/** Phone numbers are sent to the API in E.164 form, e.g. +84918892233 (the API applies the same rule). */
export const E164_PHONE = /^\+?[1-9]\d{7,14}$/;

/** Turns 0918 892 233 or 0918.892.233 into +84918892233; anything else only loses spaces, dots, dashes and brackets. */
export function normalizePhone(value: string | null | undefined): string {
  const compact = (value ?? '').trim().replace(/[\s.\-()]/g, '');
  return /^0\d{9,10}$/.test(compact) ? `+84${compact.slice(1)}` : compact;
}

export function isValidPhone(value: string | null | undefined): boolean {
  return E164_PHONE.test(normalizePhone(value));
}

/** +84918892233 -> +84 91 •••• 233, for showing a number without spelling it out. */
export function maskPhone(value: string | null | undefined): string {
  const phone = normalizePhone(value);
  if (phone.length < 7) return phone;
  const local = phone.startsWith('+84') ? `+84 ${phone.slice(3, 5)}` : phone.slice(0, 4);
  return `${local} •••• ${phone.slice(-3)}`;
}
