import { Component, OnInit, computed, inject, output, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { SigningApiService } from '../../../core/services/signing-api.service';
import { MIN_PIN_LENGTH, SigningKeyError, SigningKeyService } from '../../../core/services/signing-key.service';
import { extractApiError } from '../../../features/buyer/utils/debt-labels';
import { SigningCertificateStatus } from '../../models/signing.model';
import { ToastService } from '../toast/toast.service';

/** Đăng ký, xem và thu hồi chữ ký số của nhà cung cấp. */
@Component({
  selector: 'app-signing-certificate-card',
  standalone: true,
  host: { class: 'block' },
  imports: [DatePipe, FormsModule],
  templateUrl: './signing-certificate-card.component.html',
})
export class SigningCertificateCardComponent implements OnInit {
  private readonly api = inject(SigningApiService);
  private readonly keys = inject(SigningKeyService);
  private readonly toast = inject(ToastService);

  /** Phát true khi máy này ký được ngay. */
  readonly readyChange = output<boolean>();

  readonly minPin = MIN_PIN_LENGTH;
  readonly status = signal<SigningCertificateStatus | null>(null);
  readonly keyOnDevice = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly form = signal<'enrol' | 'revoke' | null>(null);
  readonly busy = signal(false);
  readonly formError = signal<string | null>(null);
  readonly state = computed(() => {
    const status = this.status();
    if (!status) return 'loading';
    if (!status.signingAvailable) return 'unavailable';
    if (!status.identity) return 'not-approved';
    if (!status.certificate) return 'none';
    return this.keyOnDevice() ? 'ready' : 'other-device';
  });

  password = '';
  pin = '';
  pinAgain = '';

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.loadError.set(null);
    try {
      await this.apply(await firstValueFrom(this.api.certificate()));
    } catch (error) {
      this.loadError.set(extractApiError(error, 'Không tải được thông tin chữ ký số.').message);
    }
  }

  open(form: 'enrol' | 'revoke' | null): void {
    this.password = this.pin = this.pinAgain = '';
    this.formError.set(null);
    this.form.set(form);
  }

  async enrol(): Promise<void> {
    if (this.pin.length < MIN_PIN_LENGTH) return this.formError.set(`PIN cần ít nhất ${MIN_PIN_LENGTH} ký tự.`);
    if (this.pin !== this.pinAgain) return this.formError.set('Hai lần nhập PIN không giống nhau.');
    if (this.pin === this.password) return this.formError.set('PIN phải khác mật khẩu tài khoản.');
    await this.run(async () => {
      await this.keys.enrol(this.status()!.userId, this.password, this.pin);
      await this.apply(await firstValueFrom(this.api.certificate()));
      this.toast.success('Đã đăng ký chữ ký số trên máy này.');
    });
  }

  async revoke(): Promise<void> {
    await this.run(async () => {
      const status = await firstValueFrom(this.api.revoke(this.password));
      await this.keys.forget(status.userId).catch(() => undefined);
      await this.apply(status);
      this.toast.success('Đã thu hồi chữ ký số. Tài liệu đã ký trước đó vẫn có hiệu lực.');
    });
  }

  private async run(action: () => Promise<void>): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.formError.set(null);
    try {
      await action();
      this.open(null);
    } catch (error) {
      this.formError.set(error instanceof SigningKeyError ? error.message : extractApiError(error, 'Không thực hiện được. Vui lòng thử lại.').message);
    } finally {
      this.busy.set(false);
    }
  }

  private async apply(status: SigningCertificateStatus): Promise<void> {
    this.keyOnDevice.set(!!status.certificate && (await this.keys.hasKey(status.userId, status.certificate.fingerprint)));
    this.status.set(status);
    this.readyChange.emit(this.state() === 'ready');
  }
}
