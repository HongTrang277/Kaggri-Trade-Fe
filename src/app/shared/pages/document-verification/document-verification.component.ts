import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SigningApiService } from '../../../core/services/signing-api.service';
import { extractApiError } from '../../../features/buyer/utils/debt-labels';
import { SignatureReportComponent } from '../../components/signing/signature-report.component';
import { DocumentVerification } from '../../models/signing.model';
import { saveFile } from '../../utils/save-file';

const MAX_BYTES = 10 * 1024 * 1024;

@Component({
  selector: 'app-document-verification',
  standalone: true,
  imports: [RouterModule, SignatureReportComponent],
  template: `
    <section class="max-w-3xl mx-auto space-y-6">
      <div class="kt-page-header">
        <div>
          <h1 class="kt-page-title">Kiểm tra tài liệu</h1>
          <p class="kt-page-subtitle">Chọn một file PDF để biết ai đã ký, ký lúc nào và file có bị sửa sau khi ký không. File không được lưu lại.</p>
        </div>
        <a [routerLink]="listUrl" class="kt-btn kt-btn-secondary kt-btn-sm">Về trang ký tài liệu</a>
      </div>

      <div class="kt-card bg-white p-5 sm:p-6 space-y-4 text-xs text-[#334a3f]">
        <div>
          <label for="verify-file" class="kt-label">File PDF (tối đa 10 MB)</label>
          <input id="verify-file" type="file" accept="application/pdf,.pdf" [disabled]="busy()" (change)="check($event)" class="kt-input" />
        </div>
        @if (busy()) { <div class="h-16 kt-skeleton" role="status" aria-label="Đang kiểm tra"></div> }
        @if (error(); as message) { <p class="font-semibold text-[#b42336]" role="alert">{{ message }}</p> }
        @if (report(); as result) {
          <p>Kết quả cho <strong class="break-all">{{ fileName() }}</strong></p>
          <app-signature-report [report]="result" />
        }
      </div>

      <div class="kt-card bg-white p-5 sm:p-6 space-y-3 text-xs text-[#334a3f]">
        <h2 class="text-sm font-bold text-[#0a3c26]">Kiểm tra bằng phần mềm khác</h2>
        <p>Adobe Acrobat Reader cũng đọc được các chữ ký này. Lần đầu bạn cần thêm chứng thư gốc dưới đây vào danh sách tin cậy của phần mềm.</p>
        <p class="text-[#9a5b08]">Đây là chứng thư thử nghiệm của đồ án, không phải của tổ chức chứng thực được cấp phép.</p>
        <button type="button" (click)="downloadCa()" class="kt-btn kt-btn-secondary kt-btn-sm">Tải chứng thư gốc thử nghiệm</button>
      </div>
    </section>
  `,
})
export class DocumentVerificationComponent {
  private readonly api = inject(SigningApiService);
  readonly listUrl = inject(ActivatedRoute).snapshot.data['signerRole'] === 'VENDOR' ? '/vendor/documents' : '/admin/documents';

  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly fileName = signal('');
  readonly report = signal<DocumentVerification | null>(null);

  async check(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.report.set(null);
    this.error.set(null);
    this.fileName.set(file.name);
    if (file.size > MAX_BYTES) return this.error.set('File lớn hơn 10 MB.');
    this.busy.set(true);
    try {
      this.report.set(await firstValueFrom(this.api.verifyFile(file)));
    } catch (error) {
      this.error.set(extractApiError(error, 'Không kiểm tra được file này.').message);
    } finally {
      this.busy.set(false);
      input.value = ''; // Để chọn lại đúng file đó vẫn kiểm tra lại.
    }
  }

  async downloadCa(): Promise<void> {
    try {
      saveFile(await firstValueFrom(this.api.caCertificate()), 'kaggri-demo-ca.pem');
    } catch (error) {
      this.error.set(extractApiError(error, 'Không tải được chứng thư gốc.').message);
    }
  }
}
