import { Component, computed, input } from '@angular/core';
import { DatePipe } from '@angular/common';
import { DocumentVerification, SIGNATURE_PROBLEM_LABELS, SIGNER_ROLE_LABELS } from '../../models/signing.model';

@Component({
  selector: 'app-signature-report',
  standalone: true,
  host: { class: 'block' },
  imports: [DatePipe],
  template: `
    @let summary = result();
    <div class="space-y-3" role="status">
      <div class="kt-alert" [class]="summary.cls">
        <div>
          <strong class="block font-bold">{{ summary.title }}</strong>
          <span>{{ summary.detail }}</span>
        </div>
      </div>

      @for (item of report().signatures; track item.fieldName) {
        <div class="rounded-xl border border-[#dce5de] p-3.5 text-xs text-[#334a3f]">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <strong class="text-[#0a3c26]">
              {{ item.signerRole ? roles[item.signerRole] : 'Người ký' }}: {{ item.signerName || 'Không đọc được' }}
            </strong>
            <span class="kt-badge" [class]="item.valid ? 'kt-badge-success' : 'kt-badge-danger'">{{ item.valid ? 'Hợp lệ' : 'Không hợp lệ' }}</span>
          </div>
          <p class="mt-1">{{ item.organization }} · Ký lúc {{ item.signedAt | date: 'HH:mm:ss dd/MM/yyyy' }}</p>
          <p class="mt-0.5 text-[#5c7368] break-all">Số chứng thư: {{ item.serialNumber || '—' }}</p>
          @for (problem of item.problems; track problem) {
            <p class="mt-1 font-semibold text-[#b42336]">{{ problems[problem] }}</p>
          }
        </div>
      }
    </div>
  `,
})
export class SignatureReportComponent {
  readonly report = input.required<DocumentVerification>();
  readonly roles = SIGNER_ROLE_LABELS;
  readonly problems = SIGNATURE_PROBLEM_LABELS;

  readonly result = computed(() => {
    const { status, signatures, record, coversWholeFile } = this.report();
    if (status === 'UNREADABLE') return { cls: 'kt-alert-danger', title: 'Không đọc được file', detail: 'File không phải PDF hợp lệ hoặc đã bị hỏng.' };
    if (status === 'UNSIGNED') return { cls: 'kt-alert-warning', title: 'File chưa có chữ ký số', detail: 'Ảnh chữ ký dán vào PDF không được tính là chữ ký số.' };
    if (status === 'INVALID') {
      return { cls: 'kt-alert-danger', title: 'Không hợp lệ', detail: coversWholeFile ? 'File đã bị sửa hoặc chữ ký không đáng tin. Xem chi tiết bên dưới.' : 'File đã bị thêm nội dung sau khi ký.' };
    }
    const intact = 'Nội dung không bị sửa từ lúc ký.';
    if (!record) return { cls: 'kt-alert-warning', title: 'Chữ ký hợp lệ, nhưng file không có trong hệ thống', detail: `${intact} Hãy hỏi lại nguồn gửi file.` };
    if (record.status === 'CANCELLED') return { cls: 'kt-alert-warning', title: `Tài liệu ${record.reference} đã bị hủy`, detail: intact };
    if (!record.latest) return { cls: 'kt-alert-warning', title: 'Chữ ký hợp lệ, nhưng đây là bản cũ', detail: `${intact} Tài liệu ${record.reference} đã có bản mới hơn.` };
    if (record.status !== 'SIGNED') return { cls: 'kt-alert-info', title: 'Chữ ký hợp lệ, chưa ký đủ hai bên', detail: `${intact} Tài liệu ${record.reference} mới có ${signatures.length} chữ ký.` };
    return { cls: 'kt-alert-success', title: 'Hợp lệ', detail: `${intact} Tài liệu ${record.reference} đã ký đủ hai bên.` };
  });
}
