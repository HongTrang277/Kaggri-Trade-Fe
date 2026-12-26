import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { SigningCertificate, SigningSession } from '../../shared/models/signing.model';
import { SigningApiService } from './signing-api.service';
import { SigningKeyStore } from './signing-key-store.service';

export const MIN_PIN_LENGTH = 8;
const PBKDF2_ITERATIONS = 600_000;
const RSA = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
/** messageDigest (1.2.840.113549.1.9.4) mã hóa DER, ngay sau đó là 32 byte SHA-256. */
const MESSAGE_DIGEST = Uint8Array.from([
  0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x09, 0x04, 0x31, 0x22, 0x04, 0x20,
]);

export type SigningKeyErrorCode = 'UNSUPPORTED' | 'NO_KEY' | 'WRONG_PIN' | 'FILE_MISMATCH';
const ERROR_MESSAGES: Record<SigningKeyErrorCode, string> = {
  UNSUPPORTED: 'Trình duyệt này không hỗ trợ ký số. Hãy dùng Chrome, Edge hoặc Firefox bản mới và mở trang qua HTTPS.',
  NO_KEY: 'Máy này không có khóa ký của bạn. Hãy ký trên máy đã đăng ký, hoặc đăng ký lại chữ ký số trên máy này.',
  WRONG_PIN: 'PIN không đúng.',
  FILE_MISMATCH: 'File đang xem không khớp với dữ liệu hệ thống yêu cầu ký, nên chưa ký gì cả. Hãy đóng lại và báo cho Kaggri.',
};

export class SigningKeyError extends Error {
  constructor(readonly code: SigningKeyErrorCode) {
    super(ERROR_MESSAGES[code]);
  }
}

export const toBase64 = (data: ArrayBuffer | Uint8Array): string => {
  let binary = '';
  for (const byte of data instanceof Uint8Array ? data : new Uint8Array(data)) binary += String.fromCharCode(byte);
  return btoa(binary);
};
export const fromBase64 = (text: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(atob(text), (character) => character.charCodeAt(0));

/**
 * Sinh và dùng khóa ký của nhà cung cấp ngay trong trình duyệt.
 * Khóa bí mật và PIN không bao giờ được gửi đi; máy chủ chỉ nhận khóa công khai và giá trị chữ ký.
 */
@Injectable({ providedIn: 'root' })
export class SigningKeyService {
  private readonly api = inject(SigningApiService);
  private readonly store = inject(SigningKeyStore);

  /** Tạo cặp khóa mới, xin chứng thư, rồi cất khóa đã khóa bằng PIN trên máy này. */
  async enrol(userId: string, password: string, pin: string): Promise<SigningCertificate> {
    this.assertSupported();
    await this.store.get(userId); // Không mở được nơi cất khóa thì dừng trước khi xin chứng thư.
    const pair = await crypto.subtle.generateKey(
      { ...RSA, modulusLength: 2048, publicExponent: Uint8Array.from([1, 0, 1]) }, true, ['sign', 'verify'],
    );
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const wrappedKey = await crypto.subtle.wrapKey(
      'pkcs8', pair.privateKey, await this.pinKey(pin, salt, PBKDF2_ITERATIONS, 'wrapKey'), { name: 'AES-GCM', iv },
    );

    const publicKey = await crypto.subtle.exportKey('spki', pair.publicKey);
    const issuedAt = new Date().toISOString();
    // Phải khớp với enrolmentStatement ở backend.
    const statement = ['KAGGRI-SIGNING-ENROLMENT-V1', userId, issuedAt, await sha256Hex(publicKey)].join('\n');
    const proof = await crypto.subtle.sign(RSA.name, pair.privateKey, new TextEncoder().encode(statement));
    const certificate = await firstValueFrom(
      this.api.enrol({ password, publicKey: toBase64(publicKey), issuedAt, proof: toBase64(proof) }),
    );

    await this.store.put({ userId, fingerprint: certificate.fingerprint, salt, iv, iterations: PBKDF2_ITERATIONS, wrappedKey });
    void navigator.storage?.persist?.().catch(() => false); // Hạn chế trình duyệt tự dọn khóa.
    return certificate;
  }

  async hasKey(userId: string, fingerprint: string): Promise<boolean> {
    if (!this.supported()) return false;
    return (await this.store.get(userId).catch(() => undefined))?.fingerprint === fingerprint;
  }

  forget(userId: string): Promise<void> {
    return this.store.remove(userId);
  }

  /** Kiểm tra lại file đang xem rồi mới ký. Trả về giá trị chữ ký (base64). */
  async sign(userId: string, pin: string, session: SigningSession, file: ArrayBuffer): Promise<string> {
    this.assertSupported();
    await this.assertMatches(session, file);
    const stored = await this.store.get(userId);
    if (stored?.fingerprint !== session.certificateFingerprint) throw new SigningKeyError('NO_KEY');
    let key: CryptoKey;
    try {
      key = await crypto.subtle.unwrapKey(
        'pkcs8', stored.wrappedKey, await this.pinKey(pin, stored.salt, stored.iterations, 'unwrapKey'),
        { name: 'AES-GCM', iv: stored.iv }, RSA, false, ['sign'],
      );
    } catch {
      throw new SigningKeyError('WRONG_PIN');
    }
    return toBase64(await crypto.subtle.sign(RSA.name, key, fromBase64(session.signedAttributes)));
  }

  /** Tự tính lại hash của file đang xem; phải trùng với hash nằm trong dữ liệu sắp ký. */
  async assertMatches(session: SigningSession, file: ArrayBuffer): Promise<void> {
    const bytes = new Uint8Array(file);
    const [start, before, after, rest] = session.byteRange;
    const covers = session.byteRange.length === 4 && start === 0 && before > 0 && after > before && after + rest === bytes.length;
    // Phần không được ký chỉ được phép là chỗ trống dành cho chữ ký: "<00…00>".
    const placeholder = covers && bytes[before] === 0x3c && bytes[after - 1] === 0x3e
      && bytes.subarray(before + 1, after - 1).every((byte) => byte === 0x30);
    if (!placeholder) throw new SigningKeyError('FILE_MISMATCH');

    const signed = new Uint8Array(before + rest);
    signed.set(bytes.subarray(0, before));
    signed.set(bytes.subarray(after), before);
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', signed));
    const expected = Uint8Array.from([...MESSAGE_DIGEST, ...digest]);
    const attributes = fromBase64(session.signedAttributes);
    const positions = [...attributes.keys()].filter((at) => MESSAGE_DIGEST.every((byte, index) => attributes[at + index] === byte));
    if (attributes[0] !== 0x31 || positions.length !== 1 || !expected.every((byte, index) => attributes[positions[0] + index] === byte)) {
      throw new SigningKeyError('FILE_MISMATCH');
    }
  }

  private supported(): boolean {
    return typeof indexedDB !== 'undefined' && !!globalThis.crypto?.subtle;
  }

  private assertSupported(): void {
    if (!this.supported()) throw new SigningKeyError('UNSUPPORTED');
  }

  private async pinKey(pin: string, salt: Uint8Array<ArrayBuffer>, iterations: number, usage: 'wrapKey' | 'unwrapKey'): Promise<CryptoKey> {
    const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, material, { name: 'AES-GCM', length: 256 }, false, [usage]);
  }
}

async function sha256Hex(data: ArrayBuffer): Promise<string> {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}
