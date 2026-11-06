export type Role = "BUYER" | "VENDOR" | "ADMIN";
export interface User {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: Role;
  accountStatus: string;
  buyerProfile?: {
    buyerType: string;
    companyName: string | null;
    taxCode: string | null;
  } | null;
  vendorProfile?: { displayName: string | null; approvalStatus: string } | null;
}
export interface Session {
  accessToken: string;
  refreshToken: string;
  user: User;
}
export interface Page<T> {
  items: T[];
  pagination: { page: number; limit: number; total: number; pages?: number };
}
export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string;
  displayOrder?: number;
  isActive?: boolean;
}
export interface ProductImage {
  id: string;
  url?: string;
  altText: string | null;
  displayOrder: number;
  isMain: boolean;
}
export interface Inventory {
  onHandQuantity: string;
  reservedQuantity: string;
  availableQuantity?: number;
  availability?: string;
  version?: number;
}
export interface Revision {
  id: string;
  revisionNumber: number;
  name: string;
  categoryId: string;
  category?: Category;
  description: string;
  status: string;
  saleUnit: string;
  unitPriceVnd: number;
  minimumOrderQuantity: string;
  originProvince?: string;
  originDistrict?: string;
  variety?: string;
  grade?: string;
  packagingDescription?: string;
  storageCondition?: string;
  shelfLifeDays?: number;
  images: ProductImage[];
}
export interface Product {
  id: string;
  sku: string;
  slug: string;
  visibility: string;
  revisions: Revision[];
  publishedRevision?: Revision | null;
  inventory: Inventory;
  preorderEnabled: boolean;
  preorderLeadDays: number | null;
  reviews?: Review[];
}
export interface PublicProduct extends Revision {
  sku: string;
  slug: string;
  inventory: Inventory;
  preorderEnabled: boolean;
  preorderLeadDays: number | null;
  vendor: {
    displayName: string;
    province?: string;
    businessDescription?: string;
  };
  certificationVerified: boolean;
}
export interface Document {
  id: string;
  documentType: string;
  originalFileName: string;
  verificationStatus: string;
  sizeBytes: number;
}
export interface Review {
  id: string;
  decision: string;
  reason?: string;
  createdAt: string;
  requestedDocumentTypes?: string[];
}
export interface Application {
  id: string;
  status: string;
  businessType: string;
  legalName: string;
  displayName: string;
  contactPhone: string;
  businessAddress: string;
  province: string;
  district: string;
  representativeName: string;
  representativePosition: string;
  registrationNumber: string;
  taxCode: string;
  businessDescription: string;
  submittedAt?: string;
  documents: Document[];
  reviews: Review[];
  agreement?: Agreement | null;
  vendor?: { user: { email: string; fullName: string } };
}
export interface Progress {
  application: Application | null;
  requiredDocuments: string[];
  missingDocuments: string[];
  nextActions: string[];
}
export interface Agreement {
  id: string;
  agreementNumber: string;
  status: string;
  snapshotHash?: string;
  createdAt?: string;
  effectiveFrom?: string;
  signatures?: { signerRole: string; signedAt: string; method: string }[];
  auditEvents?: { id: string; action: string; createdAt: string }[];
}
export interface SigningSession {
  id: string;
  expectedDocumentHash: string;
  expiresAt: string;
}
export interface Eligibility {
  eligible: boolean;
  requirements: {
    applicationApproved: boolean;
    agreementSigned: boolean;
    accountActive: boolean;
  };
  reasons: string[];
}
export interface Adjustment {
  id: string;
  changeQuantity: string;
  previousQuantity: string;
  newQuantity: string;
  reason: string;
  createdAt: string;
}
