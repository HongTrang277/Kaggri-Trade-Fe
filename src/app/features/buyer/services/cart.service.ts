import {
  Injectable,
  computed,
  effect,
  inject,
  signal,
  untracked,
  PLATFORM_ID,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { firstValueFrom, Observable } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { CartApi } from '../../trade/trade-api.service';
import { Cart, errorMessage } from '../../trade/trade.models';
@Injectable({ providedIn: 'root' })
export class CartService {
  private api = inject(CartApi);
  private auth = inject(AuthService);
  private browser = isPlatformBrowser(inject(PLATFORM_ID));
  private owner = '';
  private revision = 0;
  readonly data = signal<Cart | null>(null);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly items = computed(() => this.data()?.items || []);
  readonly uniqueProductsCount = computed(() => this.data()?.totalItems || 0);
  constructor() {
    effect(() => {
      const u = this.auth.currentUser();
      const id = u?.role.toLowerCase() === 'buyer' ? u.id : '';
      if (id === this.owner) return;
      this.selectOwner(id);
      if (id && this.browser) untracked(() => void this.refresh());
    });
  }
  private selectOwner(id: string) {
    if (this.owner === id) return;
    this.owner = id;
    this.revision++;
    this.data.set(null);
    this.error.set('');
    this.busy.set(false);
    this.loading.set(false);
  }
  async refresh(): Promise<void> {
    if (!this.isBuyer()) return;
    const owner = this.auth.currentUser()!.id;
    this.selectOwner(owner);
    if (this.busy()) return;
    const revision = ++this.revision;
    this.loading.set(true);
    this.error.set('');
    try {
      const data = await firstValueFrom(this.api.get());
      if (this.current(owner, revision)) this.data.set(data);
    } catch (e) {
      if (this.current(owner, revision)) this.error.set(errorMessage(e));
    } finally {
      if (this.current(owner, revision)) this.loading.set(false);
    }
  }
  private isBuyer() {
    return this.browser && this.auth.currentUser()?.role.toLowerCase() === 'buyer';
  }
  private current(owner: string, revision: number) {
    return this.auth.currentUser()?.id === owner && this.revision === revision;
  }
  private async mutate(request: Observable<Cart>): Promise<Cart | null> {
    if (!this.isBuyer()) return null;
    const owner = this.auth.currentUser()!.id;
    this.selectOwner(owner);
    if (this.busy()) return null;
    const revision = ++this.revision;
    this.busy.set(true);
    this.loading.set(false);
    this.error.set('');
    try {
      const data = await firstValueFrom(request);
      if (this.current(owner, revision)) {
        this.data.set(data);
        return data;
      }
      return null;
    } catch (e) {
      if (this.current(owner, revision))
        this.error.set(
          errorMessage(e) +
            ((e as { status?: number }).status === 0
              ? ' Hãy cập nhật giỏ để kiểm tra trước khi thêm lại sản phẩm.'
              : ''),
        );
      return null;
    } finally {
      if (this.current(owner, revision)) this.busy.set(false);
    }
  }
  add(productId: string, quantity: number) {
    return this.mutate(this.api.add(productId, quantity));
  }
  updateQuantity(itemId: string, quantity: number) {
    return this.mutate(this.api.update(itemId, quantity));
  }
  removeItem(itemId: string) {
    return this.mutate(this.api.remove(itemId));
  }
  clearCart() {
    return this.mutate(this.api.clear());
  }
}
