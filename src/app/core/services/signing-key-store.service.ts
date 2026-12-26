import { Injectable } from '@angular/core';

/** Khóa bí mật đã mã hóa bằng PIN. Không có PIN thì không dùng được bản ghi này. */
export interface StoredSigningKey {
  userId: string;
  /** Vân tay chứng thư đi cùng khóa, để biết khóa trên máy có còn dùng được không. */
  fingerprint: string;
  salt: Uint8Array<ArrayBuffer>;
  iv: Uint8Array<ArrayBuffer>;
  iterations: number;
  wrappedKey: ArrayBuffer;
}

const DATABASE = 'kaggri-signing';
const STORE = 'keys';

/** Nơi cất khóa trên máy người dùng (IndexedDB). */
@Injectable({ providedIn: 'root' })
export class SigningKeyStore {
  get(userId: string): Promise<StoredSigningKey | undefined> {
    return this.run('readonly', (store) => store.get(userId));
  }

  async put(key: StoredSigningKey): Promise<void> {
    await this.run('readwrite', (store) => store.put(key));
  }

  async remove(userId: string): Promise<void> {
    await this.run('readwrite', (store) => store.delete(userId));
  }

  private async run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open(DATABASE, 1);
      open.onupgradeneeded = () => open.result.createObjectStore(STORE, { keyPath: 'userId' });
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    try {
      return await new Promise<T>((resolve, reject) => {
        const transaction = database.transaction(STORE, mode);
        const request = action(transaction.objectStore(STORE));
        transaction.oncomplete = () => resolve(request.result);
        transaction.onabort = () => reject(transaction.error);
      });
    } finally {
      database.close();
    }
  }
}
