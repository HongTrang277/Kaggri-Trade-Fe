import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import {
  DocumentVerification,
  SigningCertificate,
  SigningCertificateStatus,
  SigningDocument,
  SigningDocumentPage,
  SigningDocumentStatus,
  SigningSession,
} from '../../shared/models/signing.model';

@Injectable({ providedIn: 'root' })
export class SigningApiService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/signing`;

  documents(query: { status?: SigningDocumentStatus | ''; page: number }): Observable<SigningDocumentPage> {
    let params = new HttpParams().set('page', query.page).set('limit', 10);
    if (query.status) params = params.set('status', query.status);
    return this.get('documents', params);
  }

  document(id: string): Observable<SigningDocument> {
    return this.get(`documents/${id}`);
  }

  documentFile(id: string): Observable<Blob> {
    return this.file(`documents/${id}/file`);
  }

  verification(id: string): Observable<DocumentVerification> {
    return this.get(`documents/${id}/verification`);
  }

  createSession(documentId: string): Observable<SigningSession> {
    return this.post(`documents/${documentId}/sessions`);
  }

  /** Đúng file sắp ký, đã có ô chữ ký của người đang ký. */
  sessionFile(sessionId: string): Observable<Blob> {
    return this.file(`sessions/${sessionId}/file`);
  }

  /** Nhà cung cấp gửi giá trị chữ ký; quản trị viên gửi mật khẩu để dùng khóa của Kaggri. */
  complete(sessionId: string, approval: { signature: string } | { password: string }): Observable<SigningDocument> {
    return this.post(`sessions/${sessionId}/complete`, { consent: true, ...approval });
  }

  certificate(): Observable<SigningCertificateStatus> {
    return this.get('certificate');
  }

  enrol(body: { password: string; publicKey: string; issuedAt: string; proof: string }): Observable<SigningCertificate> {
    return this.post('certificate', body);
  }

  revoke(password: string, reason?: string): Observable<SigningCertificateStatus> {
    return this.post('certificate/revoke', { password, ...(reason ? { reason } : {}) });
  }

  verifyFile(file: File): Observable<DocumentVerification> {
    const form = new FormData();
    form.append('file', file);
    return this.post('verify', form);
  }

  caCertificate(): Observable<Blob> {
    return this.file('ca-certificate');
  }

  private get<T>(path: string, params?: HttpParams): Observable<T> {
    return this.http.get<ApiResponse<T>>(`${this.url}/${path}`, { params }).pipe(map((res) => res.data));
  }

  private post<T>(path: string, body: object = {}): Observable<T> {
    return this.http.post<ApiResponse<T>>(`${this.url}/${path}`, body).pipe(map((res) => res.data));
  }

  private file(path: string): Observable<Blob> {
    return this.http.get(`${this.url}/${path}`, { responseType: 'blob' });
  }
}
