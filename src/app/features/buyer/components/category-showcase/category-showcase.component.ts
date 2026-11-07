import { Component, input, output, viewChild, ElementRef } from '@angular/core';
import { Product, ProductCategory } from '../../../../shared/models/product.model';
@Component({
  selector: 'app-buyer-category-showcase',
  standalone: true,
  templateUrl: './category-showcase.component.html',
  styleUrl: './category-showcase.component.scss',
})
export class BuyerCategoryShowcaseComponent {
  selected = input('all');
  categories = input<ProductCategory[]>([]);
  products = input<Product[]>([]);
  selectCategory = output<string>();
  track = viewChild<ElementRef<HTMLElement>>('categoryTrack');
  scroll(direction: number): void {
    const el = this.track()?.nativeElement;
    el?.scrollBy({ left: direction * el.clientWidth * 0.8, behavior: 'smooth' });
  }
  count(name: string): number {
    return this.products().filter((p) => p.category === name).length;
  }
  image(name: string): string | undefined {
    return this.products().find((p) => p.category === name)?.featuredImage;
  }
}
