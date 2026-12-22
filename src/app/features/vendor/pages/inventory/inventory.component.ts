import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { VendorDataService } from '../../services/vendor-data.service';
import { NumberDotPipe } from '../../../../shared/pipes/price.pipe';

@Component({
  selector: 'app-vendor-inventory',
  standalone: true,
  imports: [CommonModule, FormsModule, NumberDotPipe],
  templateUrl: './inventory.component.html',
  styleUrl: './inventory.component.scss'
})
export class VendorInventoryComponent {
  readonly vendorData = inject(VendorDataService);

  readonly stock = computed(() => {
    const totals = new Map<string, { onHandQty: number; reservedQty: number; availableQty: number }>();
    for (const product of this.vendorData.products()) {
      const unitKey = this.normalizeUnitKey(product.unit);
      const row = totals.get(unitKey) ?? { onHandQty: 0, reservedQty: 0, availableQty: 0 };
      row.onHandQty += product.onHandQty;
      row.reservedQty += product.reservedQty;
      row.availableQty += product.availableQty;
      totals.set(unitKey, row);
    }
    return totals;
  });

  private normalizeUnitKey(unit: string | undefined | null): string {
    return (unit || 'kg').trim().toLowerCase();
  }

  unitLabel(unit: string | undefined | null): string {
    switch (this.normalizeUnitKey(unit)) {
      case 'kg':
        return 'kg';
      case 'piece':
      case 'pcs':
      case 'cái':
        return 'cái';
      case 'box':
      case 'hộp':
      case 'thùng':
        return 'hộp';
      case 'bunch':
      case 'bó':
        return 'bó';
      case 'bag':
      case 'bao':
        return 'bao';
      case 'ton':
      case 'tấn':
        return 'tấn';
      default:
        return unit?.trim() || 'đơn vị';
    }
  }

  primaryTotal(field: 'onHandQty' | 'reservedQty' | 'availableQty'): { value: string; unit: string } {
    const map = this.stock();
    if (map.size === 0) return { value: '0', unit: 'kg' };
    const kgRow = map.get('kg');
    if (kgRow) {
      return { value: kgRow[field].toLocaleString('vi-VN'), unit: 'kg' };
    }
    const first = Array.from(map.entries())[0];
    return { value: first[1][field].toLocaleString('vi-VN'), unit: this.unitLabel(first[0]) };
  }

  secondaryTotals(field: 'onHandQty' | 'reservedQty' | 'availableQty'): Array<{ value: string; unit: string }> {
    const map = this.stock();
    if (map.size <= 1) return [];
    const primaryKey = map.has('kg') ? 'kg' : Array.from(map.keys())[0];
    const order = ['piece', 'box', 'bunch', 'bag'];
    return Array.from(map.entries())
      .filter(([key]) => key !== primaryKey)
      .sort(([a], [b]) => {
        const ia = order.indexOf(a);
        const ib = order.indexOf(b);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      })
      .map(([key, values]) => ({
        value: values[field].toLocaleString('vi-VN'),
        unit: this.unitLabel(key),
      }));
  }

  unitFor(id: string): string {
    const raw = this.vendorData.products().find((product) => product.id === id)?.unit;
    return this.unitLabel(raw);
  }

  constructor() { this.vendorData.fetchProductsFromBackend(true); }

  // Inbound modal state (Fix VND-15)
  inboundModalOpen = signal(false);
  selectedProductId = signal<string>('');
  inboundQty = signal<number>(1);
  inboundNote = signal<string>('Thu hoạch đợt sáng sớm');

  openInboundModal(): void {
    const list = this.vendorData.products();
    if (list.length > 0) {
      this.selectedProductId.set(list[0].id);
    }
    this.inboundQty.set(1);
    this.inboundNote.set('Thu hoạch đợt sáng sớm luống A');
    this.inboundModalOpen.set(true);
  }

  closeInboundModal(): void {
    this.inboundModalOpen.set(false);
  }

  submitInbound(): void {
    if (this.inboundQty() <= 0) return;

    this.vendorData.recordInboundStock(
      this.selectedProductId(),
      this.inboundQty(),
      this.inboundNote()
    );
    this.inboundModalOpen.set(false);
  }
}

