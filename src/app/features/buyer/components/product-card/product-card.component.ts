import { Component, input, inject, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router } from '@angular/router';
import { Product } from '../../../../shared/models/product.model';
import { PricePipe, NumberDotPipe } from '../../../../shared/pipes/price.pipe';
import { PurchaseService } from '../../../trade/purchase.service';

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
  readonly purchase = inject(PurchaseService);
  private readonly router = inject(Router);
  readonly canBuy = computed(
    () =>
      this.product().availableQty >= this.product().minOrderQty || !!this.product().preorderEnabled,
  );

  buyNow(): void { if(this.canBuy())void this.purchase.buy(this.product(),this.product().minOrderQty,true); }
  onQuickAddToCart(event:Event):void {event.preventDefault();event.stopPropagation();if(this.canBuy())void this.purchase.buy(this.product(),this.product().minOrderQty);}
}
