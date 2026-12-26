import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { DocumentVerification } from '../../models/signing.model';
import { SignatureReportComponent } from './signature-report.component';

const signature = { fieldName: 'a', signerRole: 'VENDOR' as const, signerName: 'Nguyễn Thị Hường', organization: 'HTX', serialNumber: '01', signedAt: '2026-12-26T00:00:00Z', valid: true, problems: [] };
const record = { reference: 'KAG-1', title: 'Hợp đồng', status: 'SIGNED' as const, latest: true };
const render = (report: Partial<DocumentVerification>): string => {
  const fixture = TestBed.createComponent(SignatureReportComponent);
  fixture.componentRef.setInput('report', { status: 'VALID', coversWholeFile: true, fileHash: '', signatures: [signature], record, ...report });
  fixture.detectChanges();
  return (fixture.nativeElement as HTMLElement).textContent!;
};

describe('SignatureReportComponent', () => {
  it('chỉ báo hợp lệ khi đủ hai bên và là bản mới nhất', () => {
    expect(render({})).toContain('đã ký đủ hai bên');
    expect(render({ record: { ...record, status: 'PENDING_PLATFORM' } })).toContain('chưa ký đủ hai bên');
    expect(render({ record: { ...record, latest: false } })).toContain('đây là bản cũ');
    expect(render({ record: null })).toContain('không có trong hệ thống');
  });

  it('nêu lý do khi file bị sửa', () => {
    const text = render({ status: 'INVALID', record: null, signatures: [{ ...signature, valid: false, problems: ['CONTENT_MODIFIED'] }] });
    expect(text).toContain('Không hợp lệ');
    expect(text).toContain('Nội dung đã bị sửa sau khi ký.');
  });

  it('không coi ảnh chữ ký là chữ ký số', () => {
    expect(render({ status: 'UNSIGNED', signatures: [], record: null })).toContain('File chưa có chữ ký số');
  });
});
