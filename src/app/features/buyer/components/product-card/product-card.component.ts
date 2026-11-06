import { Component, input, inject, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router } from '@angular/router';
import { Product } from '../../../../shared/models/product.model';
import { PricePipe, NumberDotPipe } from '../../../../shared/pipes/price.pipe';
import { CartService } from '../../services/cart.service';

@Component({
  selector: 'app-product-card',
  standalone: true,
  imports: [CommonModule, RouterModule, PricePipe, NumberDotPipe],
  templateUrl: './product-card.component.html',
  styleUrl: './product-card.component.scss',
})
export class ProductCardComponent {
  readonly product = input.required<Product>();
  readonly priority = input(false);
  readonly imageFailed = signal(false);
  private readonly cartService = inject(CartService);
  private readonly router = inject(Router);
  readonly canBuy = computed(
    () =>
      this.product().availableQty >= this.product().minOrderQty || !!this.product().preorderEnabled,
  );

  buyNow(): void {
    if (!this.canBuy()) return;
    const p = this.product();
    this.cartService.addToCart(p, p.minOrderQty, undefined, p.availableQty < p.minOrderQty);
    this.router.navigate(['/buyer/checkout']);
  }

  // Fix BUY-01: Add to cart without redirecting to checkout
  onQuickAddToCart(event: Event): void {
    if (!this.canBuy()) return;
    event.stopPropagation();
    event.preventDefault();
    const p = this.product();
    this.cartService.addToCart(p, p.minOrderQty, undefined, p.availableQty < p.minOrderQty);
  }
}
