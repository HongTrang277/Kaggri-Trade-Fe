import { Component, computed, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CartService } from '../buyer/services/cart.service';
import { environment } from '../../../environments/environment';
import { CartLine, issueLabel, quantityError, unit } from './trade.models';
import { PricePipe } from '../../shared/pipes/price.pipe';
@Component({
  selector: 'app-cart',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, PricePipe],
  templateUrl: './cart.page.html',
  host: { class: 'trade-ui' },
})
export class CartPage {
  readonly cart = inject(CartService);
  private router = inject(Router);
  unit = unit;
  issueLabel = issueLabel;
  selected = signal<string[]>([]);
  errors = signal<Record<string, string>>({});
  drafts: Record<string, number> = {};
  groups = computed(() => {
    const groups = new Map<string, { id: string; name: string; items: CartLine[] }>();
    for (const item of this.cart.items()) {
      if (!groups.has(item.vendor.id))
        groups.set(item.vendor.id, {
          id: item.vendor.id,
          name: item.vendor.displayName,
          items: [],
        });
      groups.get(item.vendor.id)!.items.push(item);
    }
    return [...groups.values()];
  });
  valid = computed(() => this.cart.items().filter((i) => i.isValidForCheckout));
  selectedLines = computed(() =>
    this.cart.items().filter((i) => this.selected().includes(i.id) && i.isValidForCheckout),
  );
  subtotal = computed(() => this.selectedLines().reduce((n, i) => n + i.lineSubtotalVnd, 0));
  allSelected = computed(
    () => this.valid().length > 0 && this.valid().every((i) => this.selected().includes(i.id)),
  );
  constructor() {
    void this.cart.refresh();
    let owner = '';
    let initialized = false;
    effect(() => {
      const data = this.cart.data();
      if (!data) {
        initialized = false;
        this.selected.set([]);
        return;
      }
      if (owner !== data.buyerId) {
        owner = data.buyerId;
        initialized = false;
        this.drafts = {};
        this.errors.set({});
      }
      const valid = data.items.filter((i) => i.isValidForCheckout).map((i) => i.id);
      this.selected.update((ids) => (initialized ? ids.filter((id) => valid.includes(id)) : valid));
      initialized = true;
    });
  }
  image(item: CartLine) {
    return item.mainImageUrl ? new URL(item.mainImageUrl, environment.apiUrl).href : '';
  }
  toggle(id: string, checked: boolean) {
    this.selected.update((ids) =>
      checked ? [...new Set([...ids, id])] : ids.filter((i) => i !== id),
    );
  }
  toggleAll() {
    this.selected.set(this.allSelected() ? [] : this.valid().map((i) => i.id));
  }
  async update(item: CartLine) {
    const value = Number(this.drafts[item.id] ?? item.quantity);
    const error = quantityError(value, item.saleUnit, item.minimumOrderQuantity);
    this.errors.update((errors) => ({ ...errors, [item.id]: error }));
    if (!error) {
      const data = await this.cart.updateQuantity(item.id, value);
      if (data) delete this.drafts[item.id];
    }
  }
  checkout() {
    if (this.selectedLines().length && !this.cart.busy() && !this.hasUnsavedChanges())
      this.router.navigate(['/buyer/checkout'], {
        queryParams: {
          items: this.selectedLines()
            .map((i) => i.id)
            .join(','),
        },
      });
  }
  hasUnsavedChanges(): boolean {
    return this.cart
      .items()
      .some(
        (item) =>
          this.drafts[item.id] !== undefined && Number(this.drafts[item.id]) !== item.quantity,
      );
  }
}
