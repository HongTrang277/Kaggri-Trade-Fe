import { Component, inject } from '@angular/core';
import { RouterLink, RouterOutlet, Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
@Component({
  selector: 'app-order-workspace',
  standalone: true,
  imports: [RouterLink, RouterOutlet],
  host: { class: 'trade-ui' },
  template: `<header class="workspace-header">
      <a routerLink="/buyer/catalog">KaggriTrade</a
      ><a [routerLink]="audience === 'vendor' ? '/vendor/dashboard' : '/admin/dashboard'">{{
        audience === 'vendor' ? 'Kênh người bán' : 'Quản trị'
      }}</a
      ><a [routerLink]="'/' + audience + '/orders'">Đơn hàng</a>
      @if (audience === 'admin') {
        <a routerLink="/admin/payments">Thanh toán</a>
      }
      <span>{{ auth.currentUser()?.fullName }}</span
      ><button (click)="logout()">Đăng xuất</button>
    </header>
    <router-outlet />`,
})
export class OrderWorkspace {
  readonly auth = inject(AuthService);
  private router = inject(Router);
  readonly audience = this.auth.currentUser()?.role.toLowerCase() === 'vendor' ? 'vendor' : 'admin';
  logout() {
    this.auth.logout();
    this.router.navigate(['/auth/login']);
  }
}
