import { Pipe, PipeTransform } from '@angular/core';

const SALE_UNIT_LABELS: Record<string, string> = {
  KG: 'kg',
  PIECE: 'cây/chậu',
  BOX: 'thùng',
  BUNCH: 'bó',
  BAG: 'bao',
};

export function formatSaleUnit(unit?: string | null): string {
  if (!unit) return 'kg';
  const normalized = String(unit).trim().toUpperCase();
  return SALE_UNIT_LABELS[normalized] ?? unit.toLowerCase();
}

@Pipe({
  name: 'saleUnit',
  standalone: true,
})
export class SaleUnitPipe implements PipeTransform {
  transform(unit?: string | null): string {
    return formatSaleUnit(unit);
  }
}
