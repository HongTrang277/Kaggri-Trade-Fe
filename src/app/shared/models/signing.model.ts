export type SignerRole = 'VENDOR' | 'PLATFORM';
export type SigningDocumentStatus = 'PENDING_VENDOR' | 'PENDING_PLATFORM' | 'SIGNED' | 'CANCELLED';

export interface SigningDocument {
  id: string;
  kind: 'VENDOR_AGREEMENT' | 'DEBT_AGREEMENT';
  subjectId: string;
  title: string;
  reference: string;
  status: SigningDocumentStatus;
  vendor: { id: string; displayName: string | null };
  canSign: boolean;
  currentHash: string;
  completedAt: string | null;
  createdAt: string;
  signatures: Array<{
    signerRole: SignerRole;
    signedAt: string;
    signerName: string;
    organization: string;
    serialNumber: string;
    authorizedBy: string | null;
  }>;
}

export interface SigningDocumentPage {
  items: SigningDocument[];
  page: number;
  total: number;
  totalPages: number;
}

export interface SigningSession {
  id: string;
  documentId: string;
  expiresAt: string;
  byteRange: number[];
  /** Dữ liệu được ký, base64. */
  signedAttributes: string;
  certificateFingerprint: string;
}

export interface SigningCertificate {
  id: string;
  commonName: string;
  organization: string;
  serialNumber: string;
  fingerprint: string;
  notAfter: string;
  createdAt: string;
}

export interface SigningCertificateStatus {
  userId: string;
  identity: { representativeName: string; organization: string } | null;
  certificate: SigningCertificate | null;
  signingAvailable: boolean;
}

export type SignatureProblem =
  | 'CONTENT_MODIFIED'
  | 'SIGNATURE_INVALID'
  | 'CERTIFICATE_UNTRUSTED'
  | 'CERTIFICATE_NOT_VALID_AT_SIGNING'
  | 'CERTIFICATE_REVOKED'
  | 'CHANGED_AFTER_SIGNING';

export interface DocumentVerification {
  status: 'VALID' | 'INVALID' | 'UNSIGNED' | 'UNREADABLE';
  coversWholeFile: boolean;
  fileHash: string;
  signatures: Array<{
    fieldName: string;
    signerRole: SignerRole | null;
    signerName: string;
    organization: string;
    serialNumber: string;
    signedAt: string | null;
    valid: boolean;
    problems: SignatureProblem[];
  }>;
  record: { reference: string; title: string; status: SigningDocumentStatus; latest: boolean } | null;
}

export const SIGNER_ROLE_LABELS: Record<SignerRole, string> = {
  VENDOR: 'Nhà cung cấp',
  PLATFORM: 'Kaggri',
};

export const SIGNING_STATUS_LABELS: Record<SigningDocumentStatus, { label: string; cls: string }> = {
  PENDING_VENDOR: { label: 'Chờ nhà cung cấp ký', cls: 'kt-badge-warning' },
  PENDING_PLATFORM: { label: 'Chờ Kaggri ký', cls: 'kt-badge-info' },
  SIGNED: { label: 'Đã ký đủ hai bên', cls: 'kt-badge-success' },
  CANCELLED: { label: 'Đã hủy', cls: 'kt-badge-neutral' },
};

export const SIGNATURE_PROBLEM_LABELS: Record<SignatureProblem, string> = {
  CONTENT_MODIFIED: 'Nội dung đã bị sửa sau khi ký.',
  SIGNATURE_INVALID: 'Chữ ký không khớp với khóa của người ký.',
  CERTIFICATE_UNTRUSTED: 'Chứng thư không do Kaggri-Trade cấp.',
  CERTIFICATE_NOT_VALID_AT_SIGNING: 'Chứng thư chưa có hiệu lực hoặc đã hết hạn lúc ký.',
  CERTIFICATE_REVOKED: 'Chứng thư đã bị thu hồi.',
  CHANGED_AFTER_SIGNING: 'File bị thêm nội dung sau chữ ký này.',
};
