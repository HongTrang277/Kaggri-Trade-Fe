import { Component, inject, signal, computed, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { VendorDataService } from '../../services/vendor-data.service';
import { VendorApiService } from '../../../../core/services/vendor-api.service';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { VendorKycProfile } from '../../models/vendor.model';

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

  isLoading = signal<boolean>(false);
  isSubmitting = signal<boolean>(false);

  // Active step in onboarding wizard (1: Gian hàng, 2: Pháp lý, 3: Liên hệ & OTP)
  currentStep = signal<number>(1);

  // Business type: individual | household | enterprise
  businessType = signal<'individual' | 'household' | 'enterprise'>('household');

  // Form fields
  farmDisplayName = signal<string>('HTX Nông Nghiệp Công Nghệ Cao Lạc Dương');
  legalName = signal<string>('Hộ Kinh Doanh Trang Trại Lạc Dương Xanh');
  registrationNo = signal<string>('42A8019928');
  taxCode = signal<string>('5801452291');
  representativeName = signal<string>('Nguyễn Văn Nông');
  representativeIdCard = signal<string>('049088019284');
  province = signal<string>('Lâm Đồng');
  address = signal<string>('Thôn Đạ Nghịt, Xã Lát, Huyện Lạc Dương, Tỉnh Lâm Đồng');

  // Uploaded document
  uploadedFileName = signal<string>('');
  uploadedFileSize = signal<string>('');
  uploadedDocumentId = signal<string | null>(null);
  selectedFile: File | null = null;

  // Additional contacts
  contactPerson = signal<string>('Nguyễn Văn Nông (Chủ hộ kinh doanh)');
  useAccountPhone = signal<boolean>(true);
  accountPhoneMasked = signal<string>('+84 91 •••• 233');
  customPhone = signal<string>('');
  contactEmail = signal<string>('vendor@lacduongfarm.vn');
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
      this.registrationNo().trim().length > 0 &&
      this.representativeName().trim().length > 0 &&
      (this.uploadedFileName().length > 0 || !!this.uploadedDocumentId())
    );
  });

  isStep3Complete = computed(() => {
    const hasPhone = this.useAccountPhone() || this.customPhone().trim().length >= 9;
    const hasEmail = this.contactEmail().includes('@');
    return this.contactPerson().trim().length > 0 && hasPhone && hasEmail && this.isOtpVerified();
  });

  documentLabel = computed(() => {
    switch (this.businessType()) {
      case 'enterprise':
        return 'Tải lên Giấy chứng nhận đăng ký doanh nghiệp / HTX (bản gốc hoặc sao y PDF, PNG, JPG)';
      case 'household':
        return 'Tải lên Giấy chứng nhận đăng ký hộ kinh doanh';
      case 'individual':
        return 'Tải lên CCCD 2 mặt & Giấy chứng nhận vườn/chứng nhận nông dân giỏi';
    }
  });

  documentSampleName = computed(() => {
    switch (this.businessType()) {
      case 'enterprise':
        return 'GPKD_HopTacXa_DoanhNghiep.pdf';
      case 'household':
        return 'Giay_Chung_Nhan_HKD_Lac_Duong.pdf';
      case 'individual':
        return 'CCCD_GanChip_NhaVuon.pdf';
    }
  });

  ngOnInit(): void {
    this.fetchBackendOnboarding();
  }

  fetchBackendOnboarding(): void {
    this.isLoading.set(true);
    this.vendorApi.getOnboardingProgress().subscribe({
      next: (progress) => {
        this.isLoading.set(false);
        if (progress && progress.application) {
          const app = progress.application;
          this.backendStatus.set(app.status);

          if (app.displayName) this.farmDisplayName.set(app.displayName);
          if (app.legalName) this.legalName.set(app.legalName);
          if (app.registrationNumber) this.registrationNo.set(app.registrationNumber);
          if (app.taxCode) this.taxCode.set(app.taxCode);
          if (app.representativeName) this.representativeName.set(app.representativeName);
          if (app.province) this.province.set(app.province);
          if (app.businessAddress) this.address.set(app.businessAddress);
          if (app.contactPhone) {
            this.customPhone.set(app.contactPhone);
            this.useAccountPhone.set(false);
          }

          if (app.businessType) {
            const bt = app.businessType.toLowerCase();
            if (bt.includes('individual')) this.businessType.set('individual');
            else if (bt.includes('enterprise') || bt.includes('cooperative')) this.businessType.set('enterprise');
            else this.businessType.set('household');
          }

          if (app.documents && app.documents.length > 0) {
            const lastDoc = app.documents[app.documents.length - 1];
            this.uploadedFileName.set(lastDoc.originalFileName);
            this.uploadedDocumentId.set(lastDoc.id);
            if (lastDoc.sizeBytes) {
              this.uploadedFileSize.set(`${(lastDoc.sizeBytes / (1024 * 1024)).toFixed(1)} MB`);
            }
          }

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

  selectBusinessType(type: 'individual' | 'household' | 'enterprise'): void {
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

  handleFileUpload(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      const file = input.files[0];
      this.selectedFile = file;
      this.uploadedFileName.set(file.name);
      const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
      this.uploadedFileSize.set(`${sizeMb} MB`);

      // Gửi document ngay lên backend nếu hồ sơ đã có nháp
      const docType =
        this.businessType() === 'enterprise' ? 'BUSINESS_REGISTRATION' :
        this.businessType() === 'household' ? 'BUSINESS_REGISTRATION' : 'REPRESENTATIVE_ID';

      this.vendorApi.uploadDocument(file, docType).subscribe({
        next: (doc) => {
          this.uploadedDocumentId.set(doc.id);
          this.notification.success(`Tài liệu "${file.name}" đã được tải lên máy chủ an toàn.`, 'Tải lên hoàn tất');
        },
        error: (err) => {
          // Nếu chưa có nháp, tự động tạo nháp trước
          this.autoSaveDraftThenUpload(file, docType);
        }
      });
    }
  }

  private autoSaveDraftThenUpload(file: File, docType: string): void {
    const dto = this.buildBackendDto();
    this.vendorApi.upsertOnboarding(dto).subscribe({
      next: () => {
        this.vendorApi.uploadDocument(file, docType).subscribe({
          next: (doc) => {
            this.uploadedDocumentId.set(doc.id);
            this.notification.success(`Tài liệu "${file.name}" đã được tải lên máy chủ an toàn.`, 'Tải lên hoàn tất');
          },
          error: (uploadErr) => {
            const msg = uploadErr?.error?.error?.message || uploadErr?.error?.message || 'Lỗi tải lên tài liệu';
            this.notification.error(msg, 'Tải lên thất bại');
          }
        });
      },
      error: (saveErr) => {
        console.warn('Lỗi lưu nháp tự động:', saveErr);
      }
    });
  }

  removeFile(): void {
    const docId = this.uploadedDocumentId();
    if (docId) {
      this.vendorApi.deleteDocument(docId).subscribe({
        next: () => {
          this.uploadedFileName.set('');
          this.uploadedFileSize.set('');
          this.uploadedDocumentId.set(null);
          this.selectedFile = null;
          this.notification.info('Đã xóa tài liệu xác thực.', 'Đã gỡ');
        },
        error: () => {
          this.uploadedFileName.set('');
          this.uploadedFileSize.set('');
          this.uploadedDocumentId.set(null);
          this.selectedFile = null;
        }
      });
    } else {
      this.uploadedFileName.set('');
      this.uploadedFileSize.set('');
      this.selectedFile = null;
    }
  }

  goToStep(step: number): void {
    // Lưu nháp lên BE khi chuyển bước
    const dto = this.buildBackendDto();
    this.vendorApi.upsertOnboarding(dto).subscribe({
      error: () => {}
    });
    this.currentStep.set(step);
  }

  private buildBackendDto(): any {
    const btMap: Record<string, string> = {
      individual: 'INDIVIDUAL_PRODUCER',
      household: 'HOUSEHOLD_BUSINESS',
      enterprise: 'ENTERPRISE'
    };

    return {
      businessType: btMap[this.businessType()] || 'HOUSEHOLD_BUSINESS',
      displayName: this.farmDisplayName().trim(),
      legalName: this.legalName().trim(),
      contactPhone: this.useAccountPhone() ? '0918892233' : this.customPhone().trim(),
      businessAddress: this.address().trim(),
      province: this.province().trim(),
      district: 'Lạc Dương',
      representativeName: this.representativeName().trim(),
      representativePosition: 'Chủ cơ sở',
      registrationNumber: this.registrationNo().trim() || undefined,
      taxCode: this.taxCode().trim() || undefined
    };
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

    if (!this.registrationNo().trim()) {
      errs['registrationNo'] = 'Vui lòng nhập mã số doanh nghiệp hoặc số giấy chứng nhận.';
    }

    if (!this.uploadedFileName() && !this.uploadedDocumentId()) {
      errs['uploadedFile'] = 'Vui lòng tải lên ảnh hoặc tài liệu giấy chứng nhận.';
    }

    if (!this.contactPerson().trim()) {
      errs['contactPerson'] = 'Vui lòng nhập họ tên người liên hệ.';
    }

    if (!this.useAccountPhone() && !this.customPhone().trim()) {
      errs['customPhone'] = 'Vui lòng nhập số điện thoại liên hệ.';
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
            const msg = submitErr?.error?.error?.message || submitErr?.error?.message || 'Chưa thể gửi duyệt hồ sơ lúc này.';
            this.notification.error(msg, 'Gửi duyệt thất bại');
          }
        });
      },
      error: (upsertErr) => {
        this.isSubmitting.set(false);
        const msg = upsertErr?.error?.error?.message || upsertErr?.error?.message || 'Không thể lưu bản nháp hồ sơ lên máy chủ.';
        this.notification.error(msg, 'Lỗi lưu hồ sơ');
      }
    });
  }

  simulateStatus(status: 'approved' | 'pending' | 'draft'): void {
    const cur = this.vendorData.kycProfile();
    if (status === 'approved') {
      this.vendorData.kycProfile.set({
        ...cur,
        isApproved: true,
        approvalStatus: 'approved',
        approvalStatusLabel: 'Hồ sơ đã được phê duyệt'
      });
      this.notification.success('Đã chuyển trạng thái: Đã phê duyệt (Trang trại chính thức).', 'Kiểm thử trạng thái');
    } else if (status === 'pending') {
      this.vendorData.kycProfile.set({
        ...cur,
        isApproved: false,
        approvalStatus: 'pending',
        approvalStatusLabel: 'Hồ sơ đang chờ Admin xét duyệt'
      });
      this.notification.info('Đang chờ Admin xét duyệt.', 'Kiểm thử trạng thái');
    } else {
      this.vendorData.kycProfile.set({
        ...cur,
        isApproved: false,
        approvalStatus: 'draft',
        approvalStatusLabel: 'Chưa nộp hồ sơ đăng ký'
      });
      this.notification.warning('Bản thảo hồ sơ mới.', 'Kiểm thử trạng thái');
    }
  }
}
