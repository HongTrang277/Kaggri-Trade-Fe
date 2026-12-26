import { Component, OnDestroy, computed, effect, inject, input, signal } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';

/** Xem PDF ngay trong trang. File chỉ nằm trong bộ nhớ trình duyệt. */
@Component({
  selector: 'app-pdf-preview',
  standalone: true,
  host: { class: 'block' },
  template: `
    @if (frameUrl(); as url) {
      <iframe [src]="url" title="Nội dung tài liệu PDF" class="w-full h-[55vh] min-h-72 rounded-xl border border-[#dce5de] bg-stone-50"></iframe>
      <a [href]="linkUrl()" target="_blank" rel="noopener" class="inline-block mt-1.5 text-xs font-semibold text-[#0d5a37] hover:underline">
        Không thấy nội dung? Mở trong thẻ mới
      </a>
    }
  `,
})
export class PdfPreviewComponent implements OnDestroy {
  readonly file = input.required<Blob>();
  private readonly sanitizer = inject(DomSanitizer);
  private readonly url = signal<string | null>(null);

  // Địa chỉ blob: do chính trang này tạo ra từ dữ liệu PDF nên an toàn để nhúng.
  readonly frameUrl = computed(() => (this.url() ? this.sanitizer.bypassSecurityTrustResourceUrl(this.url()!) : null));
  readonly linkUrl = computed(() => (this.url() ? this.sanitizer.bypassSecurityTrustUrl(this.url()!) : null));

  constructor() {
    effect((onCleanup) => {
      const url = URL.createObjectURL(new Blob([this.file()], { type: 'application/pdf' }));
      this.url.set(url);
      onCleanup(() => URL.revokeObjectURL(url));
    });
  }

  ngOnDestroy(): void {
    this.url.set(null);
  }
}
