import { UserRole } from './role.model';

export type AccountStatus = 'ACTIVE' | 'ONBOARDING_REQUIRED' | 'PENDING_REVIEW' | 'SUSPENDED';
export type BuyerType = 'INDIVIDUAL' | 'BUSINESS';
export type VendorApprovalStatus = 'NOT_SUBMITTED' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';

export interface BuyerProfile {
  id: string;
  buyerType: BuyerType;
  companyName: string | null;
  taxCode: string | null;
}

export interface VendorProfile {
  id: string;
  displayName: string | null;
  approvalStatus: VendorApprovalStatus;
}

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: UserRole | string;
  phone?: string | null;
  accountStatus?: AccountStatus;
  buyerProfile?: BuyerProfile | null;
  vendorProfile?: VendorProfile | null;
  avatarUrl?: string;
  organizationName?: string;
  businessLicenseNo?: string;
  isVerified?: boolean;
  createdAt?: string;
}
