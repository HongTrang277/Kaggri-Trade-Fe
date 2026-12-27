import { UserRole } from './role.model';

export type AccountStatus = 'ACTIVE' | 'ONBOARDING_REQUIRED' | 'PENDING_REVIEW' | 'SUSPENDED';
export type BuyerType = 'INDIVIDUAL' | 'BUSINESS';
export type BuyerBusinessType =
  | 'COMPANY_LIMITED'
  | 'JOINT_STOCK'
  | 'HOUSEHOLD_BUSINESS'
  | 'COOPERATIVE'
  | 'RESTAURANT_CHAIN'
  | 'OTHER';
export type BuyerKycStatus = 'UNVERIFIED' | 'PENDING_REVIEW' | 'VERIFIED' | 'REJECTED';
export type BuyerDocumentType =
  | 'BUSINESS_REGISTRATION'
  | 'TAX_REGISTRATION'
  | 'REPRESENTATIVE_ID'
  | 'FOOD_SAFETY_CERTIFICATE'
  | 'AUTHORIZATION_LETTER'
  | 'OTHER';
export type DocumentVerificationStatus = 'UPLOADED' | 'ACCEPTED' | 'REJECTED';
export type VendorApprovalStatus = 'NOT_SUBMITTED' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';

export interface BuyerDocument {
  id: string;
  documentType: BuyerDocumentType;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  verificationStatus: DocumentVerificationStatus;
  issuedAt: string | null;
  expiresAt: string | null;
  uploadedAt: string;
}

export interface BuyerProfile {
  id: string;
  buyerType: BuyerType;
  businessType?: BuyerBusinessType | null;
  companyName: string | null;
  taxCode: string | null;
  registrationNumber?: string | null;
  headquartersAddress?: string | null;
  province?: string | null;
  district?: string | null;
  representativePosition?: string | null;
  invoiceEmail?: string | null;
  invoiceAddress?: string | null;
  bankName?: string | null;
  bankAccountNumber?: string | null;
  bankAccountHolder?: string | null;
  kycStatus?: BuyerKycStatus;
  documents?: BuyerDocument[];
}

export interface UpdateProfilePayload {
  fullName?: string;
  phone?: string;
  businessType?: BuyerBusinessType;
  companyName?: string;
  taxCode?: string;
  registrationNumber?: string;
  headquartersAddress?: string;
  province?: string;
  district?: string;
  representativePosition?: string;
  invoiceEmail?: string;
  invoiceAddress?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountHolder?: string;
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
  updatedAt?: string;
}
