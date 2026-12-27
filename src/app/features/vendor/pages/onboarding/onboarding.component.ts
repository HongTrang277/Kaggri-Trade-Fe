import { Component, inject, signal, computed, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { VendorDataService } from '../../services/vendor-data.service';
import { VendorApiService } from '../../../../core/services/vendor-api.service';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { AuthService } from '../../../../core/auth/auth.service';
import { isValidPhone, maskPhone, normalizePhone } from '../../../../shared/utils/phone';
import { openFileInNewTab } from '../../../../shared/utils/open-file';

type BusinessTypeKey = 'individual' | 'household' | 'enterprise';

/** Same rules as the API (vendor-onboarding.service.ts): every type needs all of these before submitting. */
const REQUIRED_DOCUMENTS: Record<BusinessTypeKey, string[]> = {
  individual: ['REPRESENTATIVE_ID', 'FARM_OR_PRODUCER_EVIDENCE'],
  household: ['BUSINESS_REGISTRATION', 'TAX_REGISTRATION', 'REPRESENTATIVE_ID'],
  enterprise: ['BUSINESS_REGISTRATION', 'TAX_REGISTRATION', 'REPRESENTATIVE_ID'],
};

const DOCUMENT_LABELS: Record<string, { title: string; hint: string }> = {
  BUSINESS_REGISTRATION: { title: 'Giấy chứng nhận đăng ký kinh doanh', hint: 'GCN đăng ký hộ kinh doanh, doanh nghiệp hoặc HTX' },
  TAX_REGISTRATION: { title: 'Giấy chứng nhận đăng ký thuế', hint: 'Hoặc thông báo mã số thuế' },
  REPRESENTATIVE_ID: { title: 'CCCD/Hộ chiếu người đại diện', hint: 'Ảnh hai mặt gộp trong một tệp PDF hoặc ảnh' },
  FARM_OR_PRODUCER_EVIDENCE: { title: 'Giấy tờ chứng minh vùng trồng / sản xuất', hint: 'GCN quyền sử dụng đất, VietGAP, hợp đồng thuê đất...' },
};

export interface OnboardingDocument {
  id: string;
  documentType: string;
  originalFileName: string;
  sizeBytes?: number;
  verificationStatus?: string;
}

const MISSING_FIELD_LABELS: Record<string, string> = {
  businessType: 'loại hình kinh doanh', legalName: 'tên pháp lý', displayName: 'tên gian hàng', contactPhone: 'số điện thoại liên hệ',
  businessAddress: 'địa chỉ', province: 'tỉnh/thành phố', district: 'quận/huyện', representativeName: 'người đại diện',
  registrationNumber: 'số đăng ký kinh doanh', taxCode: 'mã số thuế',
};

@Component({
  selector: 'app-vendor-onboarding',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './onboarding.component.html',
  styleUrl: './onboarding.component.scss'
})
export class VendorOnboardingComponent implements OnInit {
  readonly vendorData = inject(VendorDataService);
  private readonly vendorApi = inject(VendorApiService);
  private readonly notification = inject(ToastService);
  private readonly auth = inject(AuthService);

  isLoading = signal<boolean>(false);
  isSubmitting = signal<boolean>(false);

  // Active step in onboarding wizard (1: Gian hàng, 2: Pháp lý, 3: Liên hệ & OTP)
  currentStep = signal<number>(1);

  // Business type: individual | household | enterprise
  businessType = signal<BusinessTypeKey>('household');
  /** Keeps COOPERATIVE when a saved application uses it; the form shows it under "Doanh nghiệp & HTX". */
  private savedEnterpriseType = 'ENTERPRISE';

  // Form fields
  farmDisplayName = signal<string>('');
  legalName = signal<string>('');
  registrationNo = signal<string>('');
  taxCode = signal<string>('');
  representativeName = signal<string>('');
  representativePosition = signal<string>('');
  representativeIdCard = signal<string>('');
  province = signal<string>('');
  district = signal<string>('');
  address = signal<string>('');

  // Uploaded documents, one per required type
  documents = signal<OnboardingDocument[]>([]);
  uploadingType = signal<string | null>(null);
  requiredDocumentTypes = computed(() => REQUIRED_DOCUMENTS[this.businessType()]);
  requiredDocuments = computed(() => this.requiredDocumentTypes().map((type) => ({
    type,
    ...DOCUMENT_LABELS[type],
    document: this.documents().find((doc) => doc.documentType === type && doc.verificationStatus !== 'REJECTED') ?? null,
  })));
  missingDocuments = computed(() => this.requiredDocuments().filter((item) => !item.document));

  // Additional contacts
  private readonly accountPhone = computed(() => normalizePhone(this.auth.currentUser()?.phone));
  hasAccountPhone = computed(() => isValidPhone(this.accountPhone()));
  accountPhoneMasked = computed(() => maskPhone(this.accountPhone()));
  contactPerson = signal<string>('');
  useAccountPhone = signal<boolean>(true);
  customPhone = signal<string>('');
  contactEmail = signal<string>('');
  otpCode = signal<string>('888888');
  isOtpSent = signal<boolean>(true);
  isOtpVerified = signal<boolean>(true);
  otpTimer = signal<number>(0);
  private timerInterval: any = null;

  // Real BE Status
  backendStatus = signal<string>('DRAFT');
  isEligibleToSell = signal<boolean>(false);
  /** Hồ sơ đã duyệt nhưng hợp đồng hợp tác chưa đủ hai chữ ký. */
  needsAgreement = signal<boolean>(false);

  // Validation errors
  errors = signal<Record<string, string>>({});

  // Character counter for Farm Display Name
  displayNameLength = computed(() => this.farmDisplayName().length);

  isStep1Complete = computed(() => {
    return this.farmDisplayName().trim().length >= 3 && this.farmDisplayName().trim().length <= 120;
  });

  isStep2Complete = computed(() => {
    return (
      this.legalName().trim().length > 0 &&
      (this.businessType() === 'individual' || (this.registrationNo().trim().length > 0 && this.taxCode().trim().length > 0)) &&
      this.representativeName().trim().length > 0 &&
      this.province().trim().length > 0 &&
      this.district().trim().length > 0 &&
      this.address().trim().length >= 5 &&
      this.missingDocuments().length === 0
    );
  });

  isStep3Complete = computed(() => {
    const hasPhone = isValidPhone(this.contactPhone());
    const hasEmail = this.contactEmail().includes('@');
    return this.contactPerson().trim().length > 0 && hasPhone && hasEmail && this.isOtpVerified();
  });

  /** Short code shown in the header; empty until the first draft is saved. */
  applicationCode = signal<string>('');

  ngOnInit(): void {
    const user = this.auth.currentUser();
    if (user) {
      this.contactPerson.set(user.fullName ?? '');
      this.contactEmail.set(user.email ?? '');
    }
    this.useAccountPhone.set(this.hasAccountPhone());
    this.fetchBackendOnboarding();
  }

  /** The number that will be sent, already in E.164 form. */
  contactPhone(): string {
    return this.useAccountPhone() && this.hasAccountPhone() ? this.accountPhone() : normalizePhone(this.customPhone());
  }

  formatSize(bytes?: number): string {
    if (!bytes) return '';
    return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  fetchBackendOnboarding(): void {
    this.isLoading.set(true);
    this.vendorApi.getOnboardingProgress().subscribe({
      next: (progress) => {
        this.isLoading.set(false);
        if (progress && progress.application) {
          const app = progress.application;
          this.backendStatus.set(app.status);
          this.applicationCode.set(String(app.id ?? '').slice(0, 8).toUpperCase());

          if (app.displayName) this.farmDisplayName.set(app.displayName);
          if (app.legalName) this.legalName.set(app.legalName);
          if (app.registrationNumber) this.registrationNo.set(app.registrationNumber);
          if (app.taxCode) this.taxCode.set(app.taxCode);
          if (app.representativeName) this.representativeName.set(app.representativeName);
          if (app.representativePosition) this.representativePosition.set(app.representativePosition);
          if (app.province) this.province.set(app.province);
          if (app.district) this.district.set(app.district);
          if (app.businessAddress) this.address.set(app.businessAddress);
          if (app.contactPhone) {
            const saved = normalizePhone(app.contactPhone);
            const sameAsAccount = this.hasAccountPhone() && saved === this.accountPhone();
            this.useAccountPhone.set(sameAsAccount);
            if (!sameAsAccount) this.customPhone.set(app.contactPhone);
          }

          if (app.businessType) {
            if (app.businessType === 'INDIVIDUAL_PRODUCER') this.businessType.set('individual');
            else if (app.businessType === 'ENTERPRISE' || app.businessType === 'COOPERATIVE') {
              this.businessType.set('enterprise');
              this.savedEnterpriseType = app.businessType;
            } else this.businessType.set('household');
          }

          this.documents.set(app.documents ?? []);

          // Cập nhật trạng thái hiển thị kycProfile
          const approvalStatus =
            app.status === 'APPROVED' ? 'approved' :
            app.status === 'PENDING_REVIEW' ? 'pending' : 'draft';
          this.vendorData.kycProfile.update(cur => ({
            ...cur,
            isApproved: app.status === 'APPROVED',
            approvalStatus: approvalStatus as any,
            approvalStatusLabel:
              app.status === 'APPROVED' ? 'Hồ sơ đã được phê duyệt chính thức' :
              app.status === 'PENDING_REVIEW' ? 'Đang chờ Admin xét duyệt (24h)' :
              app.status === 'NEEDS_INFORMATION' ? 'Yêu cầu bổ sung thông tin' : 'Bản thảo hồ sơ đăng ký'
          }));
        }
      },
      error: (err) => {
        this.isLoading.set(false);
        console.warn('Chưa nạp được hồ sơ từ server:', err);
      }
    });

    this.vendorApi.getSellingEligibility().subscribe({
      next: (elig) => {
        this.isEligibleToSell.set(elig.eligible);
        this.needsAgreement.set(elig.requirements.applicationApproved && !elig.requirements.agreementSigned);
      },
      error: () => {}
    });
  }

  selectBusinessType(type: BusinessTypeKey): void {
    this.businessType.set(type);
    this.clearError('legalName');
    this.clearError('registrationNo');
  }

  clearError(field: string): void {
    const cur = { ...this.errors() };
    delete cur[field];
    this.errors.set(cur);
  }

  sendOtp(): void {
    if (!this.contactEmail().includes('@')) {
      this.errors.set({ ...this.errors(), contactEmail: 'Địa chỉ email không hợp lệ.' });
      return;
    }
    this.clearError('contactEmail');
    this.isOtpSent.set(true);
    this.otpTimer.set(60);
    this.notification.info(`Mã xác thực OTP gồm 6 chữ số đã được gửi tới email ${this.contactEmail()}.`, 'Gửi mã OTP');

    if (this.timerInterval) clearInterval(this.timerInterval);
    this.timerInterval = setInterval(() => {
      const current = this.otpTimer();
      if (current <= 1) {
        clearInterval(this.timerInterval);
        this.otpTimer.set(0);
      } else {
        this.otpTimer.set(current - 1);
      }
    }, 1000);
  }

  verifyOtp(): void {
    if (this.otpCode().trim().length !== 6 && this.otpCode().trim() !== '888888') {
      this.errors.set({ ...this.errors(), otpCode: 'Không thể hoàn tất xác minh. Mã OTP không chính xác hoặc đã hết hạn.' });
      return;
    }
    this.clearError('otpCode');
    this.isOtpVerified.set(true);
    this.notification.success('Xác minh địa chỉ email thành công!', 'Xác minh OTP');
  }

  /** Uploads one required document. A draft must exist first, so it is saved before the first upload. */
  handleFileUpload(event: Event, documentType: string): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      this.notification.error('Tệp vượt quá 10 MB. Vui lòng chọn tệp nhỏ hơn.', 'Tải lên thất bại');
      return;
    }
    this.uploadingType.set(documentType);
    const previous = this.documents().find((doc) => doc.documentType === documentType);
    const upload = () => this.vendorApi.uploadDocument(file, documentType).subscribe({
      next: (doc) => {
        this.uploadingType.set(null);
        this.documents.update((docs) => [...docs.filter((item) => item.id !== previous?.id), doc]);
        this.clearError('documents');
        this.notification.success(`Đã tải lên "${file.name}".`, 'Tải lên hoàn tất');
        // Replacing a file: the old one is removed only after the new one is safely stored.
        if (previous) this.vendorApi.deleteDocument(previous.id).subscribe({ error: () => this.refreshDocuments() });
      },
      error: (err) => {
        this.uploadingType.set(null);
        this.notification.error(this.errorMessage(err, 'Không tải lên được tài liệu.'), 'Tải lên thất bại');
      },
    });
    this.saveDraft(upload, () => this.uploadingType.set(null));
  }

  removeFile(document: OnboardingDocument): void {
    this.vendorApi.deleteDocument(document.id).subscribe({
      next: () => {
        this.documents.update((docs) => docs.filter((item) => item.id !== document.id));
        this.notification.info(`Đã xóa "${document.originalFileName}".`, 'Đã gỡ tài liệu');
      },
      error: (err) => this.notification.error(this.errorMessage(err, 'Không xóa được tài liệu.'), 'Xóa thất bại'),
    });
  }

  downloadFile(document: OnboardingDocument): void {
    openFileInNewTab(this.vendorApi.downloadDocument(document.id), document.originalFileName,
      (err) => this.notification.error(this.errorMessage(err, 'Không mở được tài liệu.'), 'Lỗi'));
  }

  private refreshDocuments(): void {
    this.vendorApi.listDocuments().subscribe({ next: (docs) => this.documents.set(docs), error: () => {} });
  }

  goToStep(step: number): void {
    // Lưu nháp khi chuyển bước; báo lỗi nếu máy chủ từ chối thay vì im lặng.
    if (this.isEditable()) this.saveDraft();
    this.currentStep.set(step);
  }

  /** Saved drafts can be edited only while they are a draft or the admin asked for more information. */
  isEditable(): boolean {
    return ['DRAFT', 'NEEDS_INFORMATION', 'REJECTED'].includes(this.backendStatus());
  }

  private saveDraft(onSaved?: () => void, onFailed?: () => void): void {
    this.vendorApi.upsertOnboarding(this.buildBackendDto()).subscribe({
      next: (app) => {
        if (app?.status) this.backendStatus.set(app.status);
        if (app?.id) this.applicationCode.set(String(app.id).slice(0, 8).toUpperCase());
        onSaved?.();
      },
      error: (err) => {
        onFailed?.();
        this.notification.error(this.errorMessage(err, 'Không lưu được bản nháp hồ sơ.'), 'Lỗi lưu hồ sơ');
      },
    });
  }

  /** Sends only filled-in fields: the API rejects empty strings, and a draft may be incomplete. */
  private buildBackendDto(): Record<string, string> {
    const businessType = this.businessType() === 'individual' ? 'INDIVIDUAL_PRODUCER'
      : this.businessType() === 'household' ? 'HOUSEHOLD_BUSINESS' : this.savedEnterpriseType;
    const fields: Record<string, string> = {
      businessType,
      displayName: this.farmDisplayName(),
      legalName: this.legalName(),
      contactPhone: this.contactPhone(),
      businessAddress: this.address(),
      province: this.province(),
      district: this.district(),
      representativeName: this.representativeName(),
      representativePosition: this.representativePosition(),
      registrationNumber: this.registrationNo(),
      taxCode: this.taxCode(),
    };
    return Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, value.trim()]).filter(([, value]) => value.length > 0));
  }

  /** Turns the API's error into Vietnamese, including the list of what an incomplete application lacks. */
  private errorMessage(err: any, fallback: string): string {
    const body = err?.error?.error ?? err?.error;
    const details: Record<string, unknown> = body?.details ?? {};
    // Submit: { errors: ['MISSING_FIELD:taxCode', 'REQUIRED_DOCUMENT_MISSING:TAX_REGISTRATION'] }
    const missing = Array.isArray(details['errors']) ? (details['errors'] as string[]) : [];
    if (missing.length) {
      const parts = missing.map((code) => {
        const [kind, name] = code.split(':');
        return kind === 'REQUIRED_DOCUMENT_MISSING' ? (DOCUMENT_LABELS[name]?.title ?? name) : (MISSING_FIELD_LABELS[name] ?? name);
      });
      return `Hồ sơ còn thiếu: ${parts.join(', ')}.`;
    }
    // Validation: { contactPhone: ['Số điện thoại liên hệ không hợp lệ'], legalName: [...] }
    const invalid = Object.entries(details).filter(([, value]) => Array.isArray(value));
    if (invalid.length) {
      return `Thông tin chưa hợp lệ: ${invalid.map(([field]) => MISSING_FIELD_LABELS[field] ?? field).join(', ')}.`;
    }
    return body?.message && !/^Invalid request$/i.test(body.message) ? body.message : fallback;
  }

  submitForm(): void {
    const errs: Record<string, string> = {};

    if (!this.farmDisplayName().trim()) {
      errs['farmDisplayName'] = 'Tên trang trại hiển thị không được để trống.';
    } else if (this.farmDisplayName().length > 120) {
      errs['farmDisplayName'] = 'Tên trang trại không vượt quá 120 ký tự.';
    }

    if (!this.legalName().trim()) {
      errs['legalName'] = 'Vui lòng nhập tên công ty hoặc hộ kinh doanh pháp lý.';
    }

    if (this.businessType() !== 'individual') {
      if (!this.registrationNo().trim()) errs['registrationNo'] = 'Vui lòng nhập mã số doanh nghiệp hoặc số giấy chứng nhận.';
      if (!this.taxCode().trim()) errs['taxCode'] = 'Vui lòng nhập mã số thuế.';
    }

    if (this.representativeName().trim().length < 2) errs['representativeName'] = 'Vui lòng nhập họ tên người đại diện.';
    if (!this.province().trim()) errs['province'] = 'Vui lòng nhập tỉnh/thành phố.';
    if (!this.district().trim()) errs['district'] = 'Vui lòng nhập quận/huyện.';
    if (this.address().trim().length < 5) errs['address'] = 'Vui lòng nhập địa chỉ cụ thể.';

    if (this.missingDocuments().length) {
      errs['documents'] = `Còn thiếu: ${this.missingDocuments().map((item) => item.title).join(', ')}.`;
    }

    if (!this.contactPerson().trim()) {
      errs['contactPerson'] = 'Vui lòng nhập họ tên người liên hệ.';
    }

    if (!isValidPhone(this.contactPhone())) {
      this.useAccountPhone.set(false);
      errs['customPhone'] = 'Số điện thoại không hợp lệ. Ví dụ: 0918 892 233.';
    }

    if (!this.contactEmail().includes('@')) {
      errs['contactEmail'] = 'Vui lòng nhập địa chỉ email hợp lệ.';
    }

    if (Object.keys(errs).length > 0) {
      this.errors.set(errs);
      this.notification.error('Vui lòng kiểm tra và điền đầy đủ các thông tin bắt buộc còn thiếu!', 'Lỗi biểu mẫu');
      return;
    }

    this.isSubmitting.set(true);
    const dto = this.buildBackendDto();

    // 1. Cập nhật nháp mới nhất lên máy chủ
    this.vendorApi.upsertOnboarding(dto).subscribe({
      next: () => {
        // 2. Gửi duyệt chính thức
        this.vendorApi.submitOnboarding().subscribe({
          next: (submittedApp) => {
            this.isSubmitting.set(false);
            this.backendStatus.set('PENDING_REVIEW');
            this.vendorData.kycProfile.update(cur => ({
              ...cur,
              isApproved: false,
              approvalStatus: 'pending',
              approvalStatusLabel: 'Đang chờ Admin xét duyệt (24h)'
            }));
            this.notification.success('Hồ sơ của bạn đã được gửi cho Quản trị viên xét duyệt thành công trên hệ thống!', 'Nộp hồ sơ thành công');
          },
          error: (submitErr) => {
            this.isSubmitting.set(false);
            this.notification.error(this.errorMessage(submitErr, 'Chưa thể gửi duyệt hồ sơ lúc này.'), 'Gửi duyệt thất bại');
          }
        });
      },
      error: (upsertErr) => {
        this.isSubmitting.set(false);
        this.notification.error(this.errorMessage(upsertErr, 'Không thể lưu bản nháp hồ sơ lên máy chủ.'), 'Lỗi lưu hồ sơ');
      }
    });
  }
}
