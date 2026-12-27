import type { Observable } from 'rxjs';
import { saveFile } from './save-file';

/**
 * Shows a private file (fetched with the user's token) in a new tab.
 *
 * The tab must be opened during the click: Safari, and Chrome on some settings, block window.open once the click
 * handler has returned, so opening it after the download finishes fails silently. The empty tab is filled when the
 * file arrives. If the browser refused the tab anyway, the file is downloaded instead.
 */
export function openFileInNewTab(load: Observable<Blob>, fileName: string, onError: (error: unknown) => void): void {
  const tab = window.open('', '_blank');
  if (tab) {
    tab.document.title = fileName;
    tab.document.body.style.font = '14px system-ui, sans-serif';
    tab.document.body.textContent = 'Đang tải tài liệu…';
  }
  load.subscribe({
    next: (blob) => {
      if (!tab || tab.closed) {
        saveFile(blob, fileName);
        return;
      }
      const url = URL.createObjectURL(blob);
      tab.location.href = url;
      // The tab keeps what it already loaded; the URL only has to live long enough to be opened.
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    },
    error: (error: unknown) => {
      tab?.close();
      onError(error);
    },
  });
}
