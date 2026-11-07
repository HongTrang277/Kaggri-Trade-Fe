import { UserRole } from '../../../core/models/role.model';

export type BusinessType = 'personal' | 'household' | 'enterprise';

export interface BusinessTypeOption {
  type: BusinessType;
  label: string;
  description: string;
  tip?: string;
}

export interface UploadedLicenseFile {
  name: string;
  size: string;
  type: string;
  uploadedAt: Date;
  previewUrl?: string;
}

export interface RegisterFormState {
  role: 'buyer' | 'vendor';
  storeName: string;
  businessType: BusinessType;
  licenseFile: UploadedLicenseFile | null;
  companyName: string;
  taxCode: string;
  contactPerson: string;
  phoneOption?: 'default' | 'other';
  phoneNumber: string;
  email: string;
  otpCode: string;
  password: string;
  confirmPassword: string;
  agreeTerms: boolean;
}

export const BUSINESS_TYPE_OPTIONS: BusinessTypeOption[] = [
  {
    type: 'personal',
    label: 'Cá nhân',
    description: 'Dành cho cá nhân kinh doanh nông sản nhỏ lẻ, chưa đăng ký pháp nhân.'
  },
  {
    type: 'household',
    label: 'Hộ kinh doanh',
    description: 'Dành cho hộ sản xuất nông nghiệp, trang trại gia đình đã có giấy chứng nhận HKD.'
  },
  {
    type: 'enterprise',
    label: 'Doanh nghiệp',
    description: 'Dành cho Công ty TNHH, Cổ phần, Hợp tác xã (HTX) có mã số thuế doanh nghiệp.'
  }
];

export interface LoginFormState {
  email: string;
  password: string;
  role?: UserRole;
  rememberMe: boolean;
}

export interface MockAccount {
  role: UserRole;
  name: string;
  org: string;
  email: string;
  password: string;
  badge: string;
  description: string;
}

export const MOCK_ACCOUNTS: MockAccount[] = [
  {
    role: 'buyer',
    name: 'Trần Minh Đức',
    org: 'HTX Bách Hóa Xanh (Bên mua)',
    email: 'buyer@bachhoaxanh.vn',
    password: 'password123',
    badge: 'Người mua B2B',
    description: 'Tài khoản thu mua nông sản số lượng lớn, theo dõi đơn giao và thanh toán Escrow.'
  },
  {
    role: 'vendor',
    name: 'Nguyễn Văn Nông',
    org: 'Trang Trại HTX Lạc Dương (Bên bán)',
    email: 'vendor@lacduongfarm.vn',
    password: 'password123',
    badge: 'Người bán / Nhà vườn',
    description: 'Chủ hộ kinh doanh nông sản Đà Lạt đã xác minh chứng nhận an toàn, quản lý kho & lô hàng.'
  },
  {
    role: 'admin',
    name: 'Võ Thành Admin',
    org: 'Ban quản trị hệ thống Kaggri-Trade',
    email: 'admin@kaggritrade.vn',
    password: 'password123',
    badge: 'Quản trị viên',
    description: 'Duyệt hồ sơ hộ kinh doanh, xử lý khiếu nại chất lượng nông sản và kiểm soát đối soát.'
  }
];

