import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SigningApiService } from '../../../core/services/signing-api.service';
import { VendorApiService } from '../../../core/services/vendor-api.service';
import { AdminForbiddenComponent } from '../../../features/admin/components/forbidden/forbidden.component';
import { AdminAuthService } from '../../../features/admin/services/admin-auth.service';
import { extractApiError } from '../../../features/buyer/utils/debt-labels';
import { PdfPreviewComponent } from '../../components/signing/pdf-preview.component';
import { SignDocumentDialogComponent } from '../../components/signing/sign-document-dialog.component';
import { SignatureReportComponent } from '../../components/signing/signature-report.component';
import { SigningCertificateCardComponent } from '../../components/signing/signing-certificate-card.component';
import { ToastService } from '../../components/toast/toast.service';
import { DocumentVerification, SIGNING_STATUS_LABELS, SignerRole, SigningDocument, SigningDocumentStatus } from '../../models/signing.model';
import { saveFile } from '../../utils/save-file';

interface LegacyAgreement {
  id: string;
  agreementNumber: string;
  status: string;
  signatureType: 'DIGITAL' | 'IMAGE';
  createdAt: string;
}

/** Trang ký tài liệu, dùng chung cho nhà cung cấp và quản trị viên (route data `signerRole`). */
@Component({
  selector: 'app-signing-documents',
  standalone: true,
  imports: [
    DatePipe, RouterModule, AdminForbiddenComponent, PdfPreviewComponent, SignDocumentDialogComponent, SignatureReportComponent, SigningCertificateCardComponent,
  ],
  templateUrl: './signing-documents.component.html',
})
export class SigningDocumentsComponent implements OnInit {
  private readonly api = inject(SigningApiService);
  private readonly vendorApi = inject(VendorApiService);
  private readonly adminAuth = inject(AdminAuthService);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);

  readonly role: SignerRole = this.route.snapshot.data['signerRole'];
  readonly isVendor = this.role === 'VENDOR';
  readonly canView = computed(() => this.isVendor || this.adminAuth.canAccessModule('documents'));
  readonly canAct = computed(() => this.isVendor || this.adminAuth.canPerformAction('documents'));

  readonly statusLabels = SIGNING_STATUS_LABELS;
  readonly parties: Array<{ role: SignerRole; label: string }> = [{ role: 'VENDOR', label: 'Nhà cung cấp' }, { role: 'PLATFORM', label: 'Kaggri' }];
  readonly filters: Array<{ value: SigningDocumentStatus | ''; label: string }> = [
    { value: '', label: 'Tất cả' },
    { value: 'PENDING_VENDOR', label: 'Chờ nhà cung cấp ký' },
    { value: 'PENDING_PLATFORM', label: 'Chờ Kaggri ký' },
    { value: 'SIGNED', label: 'Đã ký đủ' },
  ];

  readonly filter = signal<SigningDocumentStatus | ''>('');
  /** Khi mở từ trang đối soát, chỉ hiện đúng tài liệu đó. */
  readonly onlyId = signal<string | null>(null);
  readonly documents = signal<SigningDocument[]>([]);
  readonly page = signal(1);
  readonly totalPages = signal(1);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly legacy = signal<LegacyAgreement[]>([]);
  readonly keyReady = signal(false);

  readonly signing = signal<SigningDocument | null>(null);
  readonly busyId = signal<string | null>(null);
  readonly preview = signal<{ id: string; file: Blob } | null>(null);
  readonly report = signal<{ id: string; result: DocumentVerification } | null>(null);

  ngOnInit(): void {
    this.route.queryParamMap.subscribe((params) => {
      this.onlyId.set(params.get('document'));
      void this.load(1);
    });
    if (this.isVendor) {
      this.vendorApi.listAgreements().subscribe({
        next: (items: LegacyAgreement[]) => this.legacy.set(items.filter((item) => item.signatureType === 'IMAGE')),
        error: () => this.toast.error('Không tải được danh sách hợp đồng ký bằng ảnh (bản cũ).'),
      });
    }
  }

  async load(page = this.page()): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);
    this.preview.set(null);
    this.report.set(null);
    try {
      const id = this.onlyId();
      if (id) {
        this.documents.set([await firstValueFrom(this.api.document(id))]);
        this.totalPages.set(1);
      } else {
        const result = await firstValueFrom(this.api.documents({ status: this.filter(), page }));
        this.documents.set(result.items);
        this.totalPages.set(Math.max(1, result.totalPages));
      }
      this.page.set(page);
    } catch (error) {
      this.loadError.set(extractApiError(error, 'Không tải được danh sách tài liệu.').message);
    } finally {
      this.loading.set(false);
    }
  }

  setFilter(value: SigningDocumentStatus | ''): void {
    this.filter.set(value);
    void this.load(1);
  }

  signatureOf(document: SigningDocument, role: SignerRole) {
    return document.signatures.find((item) => item.signerRole === role);
  }

  togglePreview(document: SigningDocument): Promise<void> {
    if (this.preview()?.id === document.id) return Promise.resolve(this.preview.set(null));
    return this.run(document.id, async () => this.preview.set({ id: document.id, file: await firstValueFrom(this.api.documentFile(document.id)) }));
  }

  download(document: SigningDocument): Promise<void> {
    return this.run(document.id, async () => saveFile(await firstValueFrom(this.api.documentFile(document.id)), `${document.reference}.pdf`));
  }

  verify(document: SigningDocument): Promise<void> {
    return this.run(document.id, async () => this.report.set({ id: document.id, result: await firstValueFrom(this.api.verification(document.id)) }));
  }

  downloadLegacy(agreement: LegacyAgreement): Promise<void> {
    return this.run(agreement.id, async () => saveFile(await firstValueFrom(this.vendorApi.downloadAgreementPdf(agreement.id)), `${agreement.agreementNumber}.pdf`));
  }

  onSigned(updated: SigningDocument): void {
    this.signing.set(null);
    this.preview.set(null);
    this.report.set(null);
    this.documents.update((list) => list.map((item) => (item.id === updated.id ? updated : item)));
    this.toast.success(updated.status === 'SIGNED' ? 'Đã ký đủ hai bên. Tài liệu có hiệu lực.' : 'Đã ký. Đang chờ Kaggri ký xác nhận.');
  }

  onDialogClosed(): void {
    this.signing.set(null);
  }

  private async run(id: string, action: () => Promise<void> | void): Promise<void> {
    if (this.busyId()) return;
    this.busyId.set(id);
    try {
      await action();
    } catch (error) {
      this.toast.error(extractApiError(error, 'Không thực hiện được thao tác.').message);
    } finally {
      this.busyId.set(null);
    }
  }
}
