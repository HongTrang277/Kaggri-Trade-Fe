import { AfterViewInit, Component, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { SigningApiService } from '../../../core/services/signing-api.service';
import { SigningKeyError, SigningKeyService } from '../../../core/services/signing-key.service';
import { AuthService } from '../../../core/auth/auth.service';
import { extractApiError } from '../../../features/buyer/utils/debt-labels';
import { SignerRole, SigningDocument, SigningSession } from '../../models/signing.model';
import { PdfPreviewComponent } from './pdf-preview.component';

/** Các lỗi làm phiên ký hiện tại không dùng được nữa; phải mở phiên mới. */
const SESSION_OVER = new Set(['SIGNING_SESSION_EXPIRED', 'SIGNING_SESSION_ALREADY_USED', 'SIGNING_SESSION_NOT_FOUND', 'SIGNING_DOCUMENT_NOT_READY']);

@Component({
  selector: 'app-sign-document-dialog',
  standalone: true,
  imports: [FormsModule, PdfPreviewComponent],
  templateUrl: './sign-document-dialog.component.html',
})
export class SignDocumentDialogComponent implements AfterViewInit {
  private readonly api = inject(SigningApiService);
  private readonly keys = inject(SigningKeyService);
  private readonly auth = inject(AuthService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  readonly document = input.required<SigningDocument>();
  readonly role = input.required<SignerRole>();
  readonly signed = output<SigningDocument>();
  readonly closed = output<void>();

  readonly file = signal<Blob | null>(null);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly sessionOver = signal(false);
  private session: SigningSession | null = null;

  secret = '';
  consent = false;

  ngAfterViewInit(): void {
    this.dialog().nativeElement.showModal();
    void this.prepare();
  }

  /** Mở phiên ký và tải đúng file sắp ký. File hiện ra ở đây chính là file được ký. */
  async prepare(): Promise<void> {
    this.error.set(null);
    this.sessionOver.set(false);
    this.file.set(null);
    this.secret = '';
    this.consent = false;
    try {
      this.session = await firstValueFrom(this.api.createSession(this.document().id));
      const file = await firstValueFrom(this.api.sessionFile(this.session.id));
      await this.keys.assertMatches(this.session, await file.arrayBuffer());
      this.file.set(file);
    } catch (error) {
      this.fail(error, true);
    }
  }

  async submit(): Promise<void> {
    const [session, file] = [this.session, this.file()];
    if (this.busy() || !session || !file || !this.consent || !this.secret) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      const approval = this.role() === 'VENDOR'
        ? { signature: await this.keys.sign(this.auth.currentUser()!.id, this.secret, session, await file.arrayBuffer()) }
        : { password: this.secret };
      this.signed.emit(await firstValueFrom(this.api.complete(session.id, approval)));
    } catch (error) {
      this.fail(error, false);
    } finally {
      this.secret = '';
      this.busy.set(false);
    }
  }

  close(event?: Event): void {
    event?.preventDefault();
    if (!this.busy()) this.closed.emit();
  }

  private fail(error: unknown, preparing: boolean): void {
    if (error instanceof SigningKeyError) return this.error.set(error.message);
    const { code, message } = extractApiError(error, 'Không ký được. Vui lòng thử lại.');
    this.error.set(message);
    this.sessionOver.set(preparing || SESSION_OVER.has(code ?? ''));
  }
}
