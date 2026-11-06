import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
  name: 'price',
  standalone: true
})
export class PricePipe implements PipeTransform {
  transform(value: number | string | null | undefined, unitSuffix: string = '₫'): string {
    if (value === null || value === undefined || isNaN(Number(value))) {
      return '0 ' + unitSuffix;
    }
    const num = Math.round(Number(value));
    const formatted = num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return unitSuffix ? `${formatted} ${unitSuffix}` : formatted;
  }
}

@Pipe({
  name: 'numberDot',
  standalone: true
})
export class NumberDotPipe implements PipeTransform {
  transform(value: number | string | null | undefined, unit: string = ''): string {
    const formattedUnit = this.formatUnit(unit);
    if (value === null || value === undefined || isNaN(Number(value))) {
      return '0' + (formattedUnit ? ` ${formattedUnit}` : '');
    }
    const num = Number(value);
    const formatted = num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return formattedUnit ? `${formatted} ${formattedUnit}` : formatted;
  }

  private formatUnit(unit: string): string {
    if (!unit) return '';
    const u = unit.trim().toUpperCase();
    if (u === 'PIECE') return 'chậu';
    if (u === 'KG') return 'kg';
    if (u === 'BOX') return 'thùng';
    if (u === 'BUNCH') return 'bó';
    if (u === 'BAG') return 'bao';
    return unit;
  }
}

