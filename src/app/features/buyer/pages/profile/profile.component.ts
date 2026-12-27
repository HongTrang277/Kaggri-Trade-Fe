import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { DebtApiService } from '../../../../core/services/debt-api.service';
import {
  AccountStatus,
  BuyerBusinessType,
  BuyerDocument,
  BuyerDocumentType,
  BuyerKycStatus,
  BuyerType,
  DocumentVerificationStatus,
  UpdateProfilePayload,
  User,
} from '../../../../core/models/user.model';
import { BuyerCreditAccount } from '../../../../shared/models/debt.model';
import { PricePipe } from '../../../../shared/pipes/price.pipe';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import {
  CREDIT_ACCOUNT_STATUS_LABELS,
  extractApiError,
} from '../../utils/debt-labels';

interface ProfileFormState {
  fullName: string;
  email: string;
  phone: string;
  businessType: BuyerBusinessType | '';
  companyName: string;
  taxCode: string;
  registrationNumber: string;
  headquartersAddress: string;
  province: string;
  district: string;
  representativePosition: string;
  invoiceEmail: string;
  invoiceAddress: string;
  bankName: string;
  bankAccountNumber: string;
  bankAccountHolder: string;
}

const EMPTY_FORM: ProfileFormState = {
  fullName: '',
  email: '',
  phone: '',
  businessType: '',
  companyName: '',
  taxCode: '',
  registrationNumber: '',
  headquartersAddress: '',
  province: '',
  district: '',
  representativePosition: '',
  invoiceEmail: '',
  invoiceAddress: '',
  bankName: '',
  bankAccountNumber: '',
  bankAccountHolder: '',
};

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, PricePipe],
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.scss',
})
export class ProfileComponent implements OnInit {
  readonly authService = inject(AuthService);
  private readonly debtApi = inject(DebtApiService);
  private readonly notification = inject(ToastService);

  readonly accountStatusLabels = CREDIT_ACCOUNT_STATUS_LABELS;

  readonly businessTypeOptions: { value: BuyerBusinessType; label: string }[] = [
    { value: 'COMPANY_LIMITED', label: 'Công ty TNHH' },
    { value: 'JOINT_STOCK', label: 'Công ty Cổ phần' },
    { value: 'HOUSEHOLD_BUSINESS', label: 'Hộ kinh doanh cá thể' },
    { value: 'COOPERATIVE', label: 'Hợp tác xã' },
    { value: 'RESTAURANT_CHAIN', label: 'Chuỗi nhà hàng / Bếp ăn' },
    { value: 'OTHER', label: 'Loại hình khác' },
  ];

  readonly documentTypeOptions: { value: BuyerDocumentType; label: string }[] = [
    { value: 'BUSINESS_REGISTRATION', label: 'Giấy phép đăng ký kinh doanh (GPKD)' },
    { value: 'TAX_REGISTRATION', label: 'Giấy chứng nhận mã số thuế' },
    { value: 'REPRESENTATIVE_ID', label: 'CCCD / Hộ chiếu người đại diện' },
    { value: 'FOOD_SAFETY_CERTIFICATE', label: 'Chứng nhận vệ sinh ATTP' },
    { value: 'AUTHORIZATION_LETTER', label: 'Giấy ủy quyền mua hàng' },
    { value: 'OTHER', label: 'Chứng từ khác' },
  ];

  readonly userAccountStatusMap: Record<AccountStatus, { label: string; className: string }> = {
    ACTIVE: { label: 'Đang hoạt động', className: 'bg-emerald-500/20 text-emerald-100 border-emerald-300/30' },
    ONBOARDING_REQUIRED: { label: 'Cần hoàn thiện hồ sơ', className: 'bg-amber-500/20 text-amber-100 border-amber-300/30' },
    PENDING_REVIEW: { label: 'Đang xét duyệt', className: 'bg-sky-500/20 text-sky-100 border-sky-300/30' },
    SUSPENDED: { label: 'Tạm khóa', className: 'bg-rose-500/20 text-rose-100 border-rose-300/30' },
  };

  readonly kycStatusMap: Record<BuyerKycStatus, { label: string; className: string; dotClass: string }> = {
    UNVERIFIED: { label: 'Chưa xác minh', className: 'bg-stone-100 text-stone-700 border-stone-200', dotClass: 'bg-stone-400' },
    PENDING_REVIEW: { label: 'Đang thẩm định KYC', className: 'bg-amber-50 text-amber-800 border-amber-200', dotClass: 'bg-amber-500' },
    VERIFIED: { label: 'Đã xác minh pháp lý', className: 'bg-emerald-50 text-[#0d623b] border-emerald-200', dotClass: 'bg-emerald-600' },
    REJECTED: { label: 'Cần bổ sung hồ sơ', className: 'bg-rose-50 text-rose-800 border-rose-200', dotClass: 'bg-rose-500' },
  };

  readonly docVerificationMap: Record<DocumentVerificationStatus, { label: string; className: string }> = {
    UPLOADED: { label: 'Đã tải lên', className: 'bg-sky-50 text-sky-800 border-sky-200' },
    ACCEPTED: { label: 'Đã xác minh', className: 'bg-emerald-50 text-[#0d623b] border-emerald-200' },
    REJECTED: { label: 'Bị từ chối', className: 'bg-rose-50 text-rose-800 border-rose-200' },
  };

  isLoading = signal(false);
  isSaving = signal(false);
  isUploadingDoc = signal(false);
  isSubmittingKyc = signal(false);
  deletingDocId = signal<string | null>(null);

  loadedUser = signal<User | null>(null);
  documents = signal<BuyerDocument[]>([]);

  creditAccounts = signal<BuyerCreditAccount[]>([]);
  isLoadingCredit = signal(true);
  creditLoadError = signal<string | null>(null);

  profile: ProfileFormState = { ...EMPTY_FORM };
  private originalSnapshot = JSON.stringify(EMPTY_FORM);

  // Document upload form state
  selectedFile = signal<File | null>(null);
  uploadDocType: BuyerDocumentType = 'BUSINESS_REGISTRATION';
  uploadIssuedAt = '';
  uploadExpiresAt = '';

  readonly buyerType = computed<BuyerType>(() => {
    return this.loadedUser()?.buyerProfile?.buyerType ?? this.authService.currentUser()?.buyerProfile?.buyerType ?? 'INDIVIDUAL';
  });

  readonly isBusinessBuyer = computed(() => this.buyerType() === 'BUSINESS');

  readonly kycStatus = computed<BuyerKycStatus>(() => {
    return this.loadedUser()?.buyerProfile?.kycStatus ?? 'UNVERIFIED';
  });

  readonly isLegalIdentityLocked = computed(() => this.kycStatus() === 'VERIFIED');

  readonly accountStatus = computed<AccountStatus>(() => {
    return this.loadedUser()?.accountStatus ?? this.authService.currentUser()?.accountStatus ?? 'ACTIVE';
  });

  readonly displayTitle = computed(() => {
    const u = this.loadedUser() ?? this.authService.currentUser();
    if (this.isBusinessBuyer() && this.profile.companyName.trim()) {
      return this.profile.companyName.trim();
    }
    return this.profile.fullName.trim() || u?.fullName || 'Tài khoản người mua';
  });

  readonly initials = computed(() => {
    const text = this.displayTitle();
    const parts = text.split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'KT';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  });

  readonly totalCreditLimit = computed(() =>
    this.creditAccounts().reduce((sum, acc) => sum + (acc.creditLimitVnd || 0), 0),
  );
  readonly totalAvailableCredit = computed(() =>
    this.creditAccounts().reduce((sum, acc) => sum + (acc.availableCreditVnd || 0), 0),
  );
  readonly totalOverdue = computed(() =>
    this.creditAccounts().reduce((sum, acc) => sum + (acc.overdueAmountVnd || 0), 0),
  );

  readonly checklistItems = computed(() => {
    const items = [
      { label: 'Họ tên người liên hệ', done: this.profile.fullName.trim().length >= 2 },
      { label: 'Số điện thoại liên hệ', done: /^\+?[0-9]{8,15}$/.test(this.profile.phone.trim()) },
      { label: 'Địa chỉ liên hệ / trụ sở', done: this.profile.headquartersAddress.trim().length > 0 },
    ];
    if (this.isBusinessBuyer()) {
      items.push(
        { label: 'Tên doanh nghiệp & Mã số thuế', done: !!this.profile.companyName.trim() && !!this.profile.taxCode.trim() },
        { label: 'Thông tin hóa đơn VAT', done: !!this.profile.invoiceEmail.trim() },
      );
    }
    items.push({ label: 'Chứng từ pháp lý (KYC)', done: this.documents().length > 0 });
    return items;
  });

  readonly completionPercent = computed(() => {
    const items = this.checklistItems();
    if (!items.length) return 0;
    return Math.round((items.filter((i) => i.done).length / items.length) * 100);
  });

  get hasUnsavedChanges(): boolean {
    return JSON.stringify(this.profile) !== this.originalSnapshot;
  }

  get canSubmitKyc(): boolean {
    if (this.kycStatus() === 'VERIFIED' || this.documents().length === 0) return false;
    if (this.isBusinessBuyer() && (!this.profile.companyName.trim() || !this.profile.taxCode.trim())) return false;
    return true;
  }

  ngOnInit(): void {
    this.loadProfile();
    this.loadCreditAccounts();
  }

  loadCreditAccounts(): void {
    this.isLoadingCredit.set(true);
    this.creditLoadError.set(null);
    this.debtApi.getBuyerCreditAccounts().subscribe({
      next: (accounts) => {
        this.creditAccounts.set(accounts || []);
        this.isLoadingCredit.set(false);
      },
      error: (err) => {
        this.isLoadingCredit.set(false);
        this.creditLoadError.set(extractApiError(err, 'Không thể tải thông tin hạn mức mua chịu.').message);
      },
    });
  }

  loadProfile(): void {
    this.isLoading.set(true);
    this.authService.getMyProfile().subscribe({
      next: (user) => {
        this.isLoading.set(false);
        this.applyUserToForm(user);
      },
      error: () => {
        this.isLoading.set(false);
        const fallback = this.authService.currentUser();
        if (fallback) {
          this.applyUserToForm(fallback);
        }
      },
    });
  }

  private applyUserToForm(user: User): void {
    this.loadedUser.set(user);
    const bp = user.buyerProfile;
    this.documents.set(bp?.documents ?? []);
    this.profile = {
      fullName: user.fullName || '',
      email: user.email || '',
      phone: user.phone || '',
      businessType: bp?.businessType || '',
      companyName: bp?.companyName || '',
      taxCode: bp?.taxCode || '',
      registrationNumber: bp?.registrationNumber || '',
      headquartersAddress: bp?.headquartersAddress || '',
      province: bp?.province || '',
      district: bp?.district || '',
      representativePosition: bp?.representativePosition || '',
      invoiceEmail: bp?.invoiceEmail || '',
      invoiceAddress: bp?.invoiceAddress || '',
      bankName: bp?.bankName || '',
      bankAccountNumber: bp?.bankAccountNumber || '',
      bankAccountHolder: bp?.bankAccountHolder || '',
    };
    this.originalSnapshot = JSON.stringify(this.profile);
    if (!this.isBusinessBuyer()) {
      this.uploadDocType = 'REPRESENTATIVE_ID';
    }
  }

  resetForm(): void {
    this.profile = JSON.parse(this.originalSnapshot) as ProfileFormState;
  }

  copyHeadquartersToInvoice(): void {
    const parts = [
      this.profile.headquartersAddress.trim(),
      this.profile.district.trim(),
      this.profile.province.trim(),
    ].filter(Boolean);
    this.profile.invoiceAddress = parts.join(', ');
  }

  saveProfile(): void {
    const fullName = this.profile.fullName.trim();
    const phone = this.profile.phone.trim();
    const taxCode = this.profile.taxCode.trim();
    const invoiceEmail = this.profile.invoiceEmail.trim();

    if (fullName.length < 2) {
      this.notification.error('Họ tên người liên hệ phải có ít nhất 2 ký tự.', 'Dữ liệu chưa hợp lệ');
      return;
    }
    if (phone && !/^\+?[0-9]{8,15}$/.test(phone)) {
      this.notification.error('Số điện thoại không hợp lệ (8–15 chữ số, có thể bắt đầu bằng +).', 'Dữ liệu chưa hợp lệ');
      return;
    }
    if (this.isBusinessBuyer() && taxCode && !/^[0-9]{10}(-[0-9]{3})?$/.test(taxCode) && !/^[0-9]{13}$/.test(taxCode)) {
      this.notification.error('Mã số thuế doanh nghiệp thường gồm 10 hoặc 13 chữ số (ví dụ: 0312345678 hoặc 0312345678-001).', 'Dữ liệu chưa hợp lệ');
      return;
    }
    if (invoiceEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(invoiceEmail)) {
      this.notification.error('Email nhận hóa đơn điện tử không hợp lệ.', 'Dữ liệu chưa hợp lệ');
      return;
    }

    const dto: UpdateProfilePayload = {
      fullName,
      ...(phone ? { phone } : {}),
      headquartersAddress: this.profile.headquartersAddress.trim(),
      province: this.profile.province.trim(),
      district: this.profile.district.trim(),
      ...(invoiceEmail ? { invoiceEmail } : {}),
      invoiceAddress: this.profile.invoiceAddress.trim(),
      bankName: this.profile.bankName.trim(),
      bankAccountNumber: this.profile.bankAccountNumber.trim(),
      bankAccountHolder: this.profile.bankAccountHolder.trim(),
    };

    if (this.isBusinessBuyer()) {
      if (this.profile.businessType) {
        dto.businessType = this.profile.businessType;
      }
      dto.representativePosition = this.profile.representativePosition.trim();
      if (!this.isLegalIdentityLocked()) {
        dto.companyName = this.profile.companyName.trim();
        dto.taxCode = taxCode;
        dto.registrationNumber = this.profile.registrationNumber.trim();
      }
    }

    this.isSaving.set(true);
    this.authService.updateProfile(dto).subscribe({
      next: (updatedUser) => {
        this.isSaving.set(false);
        this.applyUserToForm(updatedUser);
        this.notification.success('Đã cập nhật hồ sơ pháp lý và thông tin liên hệ.', 'Đã lưu');
      },
      error: (err) => {
        this.isSaving.set(false);
        const msg = err?.error?.error?.message || err?.error?.message || 'Không thể lưu hồ sơ, vui lòng kiểm tra lại.';
        this.notification.error(Array.isArray(msg) ? msg.join(', ') : msg, 'Lỗi lưu hồ sơ');
      },
    });
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    if (!file) {
      this.selectedFile.set(null);
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      this.notification.error('Dung lượng tệp tối đa là 10MB.', 'Tệp quá lớn');
      input.value = '';
      this.selectedFile.set(null);
      return;
    }
    this.selectedFile.set(file);
  }

  uploadDocument(): void {
    const file = this.selectedFile();
    if (!file) {
      this.notification.error('Vui lòng chọn tệp PDF, PNG hoặc JPEG trước khi tải lên.', 'Thiếu tệp');
      return;
    }
    this.isUploadingDoc.set(true);
    this.authService
      .uploadBuyerDocument({
        file,
        documentType: this.uploadDocType,
        issuedAt: this.uploadIssuedAt || undefined,
        expiresAt: this.uploadExpiresAt || undefined,
      })
      .subscribe({
        next: (doc) => {
          this.isUploadingDoc.set(false);
          this.documents.update((list) => [doc, ...list]);
          this.selectedFile.set(null);
          this.uploadIssuedAt = '';
          this.uploadExpiresAt = '';
          this.notification.success(`Đã tải lên "${doc.originalFileName}".`, 'Tải lên thành công');
        },
        error: (err) => {
          this.isUploadingDoc.set(false);
          const msg = err?.error?.error?.message || err?.error?.message || 'Không thể tải lên chứng từ.';
          this.notification.error(Array.isArray(msg) ? msg.join(', ') : msg, 'Lỗi tải tệp');
        },
      });
  }

  downloadDocument(doc: BuyerDocument): void {
    this.authService.downloadBuyerDocument(doc.id).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = doc.originalFileName;
        anchor.click();
        URL.revokeObjectURL(url);
      },
      error: () => {
        this.notification.error('Không thể tải xuống chứng từ này.', 'Lỗi tải xuống');
      },
    });
  }

  deleteDocument(doc: BuyerDocument): void {
    this.deletingDocId.set(doc.id);
    this.authService.deleteBuyerDocument(doc.id).subscribe({
      next: () => {
        this.deletingDocId.set(null);
        this.documents.update((list) => list.filter((d) => d.id !== doc.id));
        this.notification.success('Đã xóa chứng từ.', 'Hoàn tất');
      },
      error: (err) => {
        this.deletingDocId.set(null);
        const msg = err?.error?.error?.message || err?.error?.message || 'Không thể xóa chứng từ này.';
        this.notification.error(msg, 'Lỗi xóa chứng từ');
      },
    });
  }

  submitKyc(): void {
    this.isSubmittingKyc.set(true);
    this.authService.submitBuyerKyc().subscribe({
      next: (updatedUser) => {
        this.isSubmittingKyc.set(false);
        this.applyUserToForm(updatedUser);
        this.notification.success('Hồ sơ pháp lý đã được gửi để thẩm định KYC.', 'Đã gửi duyệt');
      },
      error: (err) => {
        this.isSubmittingKyc.set(false);
        const msg = err?.error?.error?.message || err?.error?.message || 'Không thể gửi hồ sơ KYC.';
        this.notification.error(Array.isArray(msg) ? msg.join(', ') : msg, 'Chưa thể gửi duyệt');
      },
    });
  }

  getDocTypeLabel(type: BuyerDocumentType): string {
    return this.documentTypeOptions.find((o) => o.value === type)?.label ?? type;
  }

  formatFileSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
}
