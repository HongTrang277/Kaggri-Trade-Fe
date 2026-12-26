import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../environments/environment';
import { SigningSession } from '../../shared/models/signing.model';
import { SigningKeyStore, StoredSigningKey } from './signing-key-store.service';
import { SigningKeyService, fromBase64, toBase64 } from './signing-key.service';

const PIN = 'pin-rat-kho-doan';
const PASSWORD = 'MatKhauTaiKhoan1!';
const FINGERPRINT = 'f'.repeat(64);
const text = (value: string) => new TextEncoder().encode(value);

class MemoryStore {
  readonly keys = new Map<string, StoredSigningKey>();
  get = async (userId: string) => this.keys.get(userId);
  put = async (key: StoredSigningKey) => void this.keys.set(key.userId, key);
  remove = async (userId: string) => void this.keys.delete(userId);
}

/** Dựng file và dữ liệu cần ký giống backend: hash của file nằm trong thuộc tính messageDigest. */
async function prepared(changes: Partial<SigningSession> = {}): Promise<{ session: SigningSession; file: ArrayBuffer }> {
  const [head, gap, tail] = ['%PDF noi dung hop dong /Contents ', `<${'0'.repeat(64)}>`, ' /Type /Sig %%EOF'];
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', text(head + tail)));
  const attributes = Uint8Array.from([0x31, 0x31, 0x30, 0x2f, 6, 9, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 1, 9, 4, 0x31, 0x22, 4, 0x20, ...digest]);
  return {
    file: text(head + gap + tail).buffer,
    session: {
      id: 'session', documentId: 'document', expiresAt: '', certificateFingerprint: FINGERPRINT, signedAttributes: toBase64(attributes),
      byteRange: [0, head.length, head.length + gap.length, tail.length], ...changes,
    },
  };
}

describe('SigningKeyService', () => {
  let service: SigningKeyService;
  let http: HttpTestingController;
  let store: MemoryStore;

  /** Đăng ký và trả về nội dung đã gửi lên máy chủ. */
  const enrol = async () => {
    const done = service.enrol('user-1', PASSWORD, PIN);
    const request = await vi.waitFor(() => http.expectOne(`${environment.apiUrl}/signing/certificate`), { timeout: 10_000 });
    request.flush({ data: { fingerprint: FINGERPRINT } });
    await done;
    return request.request.body as { password: string; publicKey: string; issuedAt: string; proof: string };
  };
  const publicKey = (spki: string) => crypto.subtle.importKey('spki', fromBase64(spki), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, true, ['verify']);

  beforeEach(() => {
    vi.stubGlobal('indexedDB', globalThis.indexedDB ?? {}); // jsdom không có IndexedDB; nơi cất khóa đã được thay bằng bộ nhớ.
    store = new MemoryStore();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: SigningKeyStore, useValue: store }],
    });
    service = TestBed.inject(SigningKeyService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    http.verify();
    vi.unstubAllGlobals();
  });

  it('chỉ gửi khóa công khai và bằng chứng giữ khóa, không gửi khóa bí mật hay PIN', async () => {
    const body = await enrol();
    expect(Object.keys(body).sort()).toEqual(['issuedAt', 'password', 'proof', 'publicKey']);
    expect(JSON.stringify(body)).not.toContain(PIN);

    const key = await publicKey(body.publicKey); // Nhập được dạng SPKI nghĩa là khóa công khai.
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', fromBase64(body.publicKey)))].map((byte) => byte.toString(16).padStart(2, '0')).join('');
    const statement = `KAGGRI-SIGNING-ENROLMENT-V1\nuser-1\n${body.issuedAt}\n${hash}`;
    expect(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, fromBase64(body.proof), text(statement))).toBe(true);
  });

  it('chỉ cất khóa đã mã hóa, không cất PIN', async () => {
    await enrol();
    const saved = store.keys.get('user-1')!;
    expect(Object.keys(saved).sort()).toEqual(['fingerprint', 'iterations', 'iv', 'salt', 'userId', 'wrappedKey']);
    await expect(crypto.subtle.importKey('pkcs8', saved.wrappedKey, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'])).rejects.toBeDefined();
    expect(await service.hasKey('user-1', FINGERPRINT)).toBe(true);
    expect(await service.hasKey('user-1', 'chứng thư khác')).toBe(false);
    expect(await service.hasKey('user-2', FINGERPRINT)).toBe(false);
  });

  it('không cất khóa khi máy chủ từ chối đăng ký', async () => {
    const done = service.enrol('user-1', 'sai mật khẩu', PIN);
    const request = await vi.waitFor(() => http.expectOne(`${environment.apiUrl}/signing/certificate`), { timeout: 10_000 });
    request.flush({ error: { code: 'INVALID_CREDENTIALS' } }, { status: 403, statusText: 'Forbidden' });
    await expect(done).rejects.toMatchObject({ status: 403 });
    expect(store.keys.size).toBe(0);
  });

  it('ký đúng dữ liệu của phiên bằng PIN đúng và từ chối PIN sai', async () => {
    const { publicKey: spki } = await enrol();
    const { session, file } = await prepared();
    const signature = await service.sign('user-1', PIN, session, file);
    expect(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', await publicKey(spki), fromBase64(signature), fromBase64(session.signedAttributes))).toBe(true);
    await expect(service.sign('user-1', 'pin-khac-hoan-toan', session, file)).rejects.toMatchObject({ code: 'WRONG_PIN' });
  });

  it('báo không có khóa khi chứng thư thuộc máy khác', async () => {
    const { session, file } = await prepared();
    await expect(service.sign('user-1', PIN, session, file)).rejects.toMatchObject({ code: 'NO_KEY' });
    await enrol();
    await expect(service.sign('user-1', PIN, { ...session, certificateFingerprint: 'khác' }, file)).rejects.toMatchObject({ code: 'NO_KEY' });
  });

  it('không ký khi file đang xem khác với dữ liệu được yêu cầu ký', async () => {
    await enrol();
    const { session, file } = await prepared();
    const refuse = async (changedSession: SigningSession, changedFile: ArrayBuffer) =>
      expect(service.sign('user-1', PIN, changedSession, changedFile)).rejects.toMatchObject({ code: 'FILE_MISMATCH' });

    const edited = file.slice(0);
    new Uint8Array(edited)[8] ^= 1;
    await refuse(session, edited);
    // Giấu nội dung vào phần không được ký.
    const hidden = file.slice(0);
    new Uint8Array(hidden)[session.byteRange[1] + 5] = 0x41;
    await refuse(session, hidden);
    // Vùng ký không phủ hết file.
    await refuse({ ...session, byteRange: [0, session.byteRange[1], session.byteRange[2], session.byteRange[3] - 1] }, file);
    // Dữ liệu cần ký không phải của một tài liệu PDF.
    await refuse({ ...session, signedAttributes: toBase64(text('KAGGRI-SIGNING-ENROLMENT-V1')) }, file);
  });
});
