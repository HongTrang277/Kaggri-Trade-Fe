import { CommonModule, DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, map, of } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from '../core/auth/auth.service';
import { AdminApiService } from '../core/services/admin-api.service';
import { DebtApiService } from '../core/services/debt-api.service';
import { ToastService } from './components/toast/toast.service';
import { AdminDebtSummary } from './models/debt.model';
import { SaleUnitPipe } from './pipes/sale-unit.pipe';

interface RecentOrderRow {
  orderNumber: string;
  createdAt: string;
  totalVnd: number;
  status: string;
  vendor: { displayName: string };
}

interface OverviewData {
  orders: number;
  waiting: number;
  lowStock: number;
  pending: number;
  allocated: number;
  collected: number;
  refunded: number;
  outstanding: number;
  recent: RecentOrderRow[];
}

interface PendingModerationRow {
  id: string;
  vendor: { displayName: string };
  revisions: Array<{
    id: string;
    name: string;
    unitPriceVnd: number;
    saleUnit: string;
    minimumOrderQuantity: string;
    images: Array<{ id: string; storageKey: string }>;
  }>;
}

@Component({
  selector: 'app-overview-dashboard',
  standalone: true,
  imports: [CommonModule, DatePipe, RouterLink, SaleUnitPipe],
  template: `
    <div class="max-w-7xl mx-auto space-y-6 animate-fadeIn">

      <!-- ================================================================ -->
      <!-- ATMOSPHERIC GLASS EXECUTIVE HEADER BANNER                        -->
      <!-- ================================================================ -->
      <section class="relative overflow-hidden rounded-2xl bg-[#072e1d] px-6 py-6 sm:px-7 sm:py-7 shadow-[0_22px_50px_-24px_rgba(5,32,20,0.55)]">
        <img
          src="/img/login-bg-highland.jpg"
          alt=""
          aria-hidden="true"
          class="absolute inset-0 w-full h-full object-cover object-center opacity-35 scale-105 pointer-events-none"
        />
        <div
          aria-hidden="true"
          class="absolute inset-0 pointer-events-none"
          style="background: radial-gradient(ellipse 55% 90% at 92% 10%, rgba(224,180,78,0.28), transparent 62%), linear-gradient(115deg, rgba(6,36,22,0.9) 0%, rgba(10,58,36,0.72) 58%, rgba(14,76,47,0.62) 100%);"
        ></div>

        <div class="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div class="space-y-1">
            <span class="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#e8c36a]">
              <span class="w-1.5 h-1.5 rounded-full bg-[#e8c36a]"></span>
              {{ admin ? 'Trung tâm điều hành toàn sàn' : 'Kênh Nhà Cung Cấp' }}
            </span>
            <h1 class="text-2xl sm:text-[28px] font-bold tracking-tight text-white">
              {{ admin ? 'Điều hành Kaggri Trade' : (vendorDisplayName() || 'Tổng quan trang trại') }}
            </h1>
          </div>

          <div class="flex flex-wrap items-center gap-2.5 text-xs">
            <button type="button" (click)="load()" [disabled]="loading()" class="kt-glass-pill inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-semibold text-white cursor-pointer disabled:opacity-50">
              <svg class="w-3.5 h-3.5 text-[#e8c36a]" [class.animate-spin]="loading()" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              <span>Làm mới</span>
            </button>

            @if (admin) {
              <a routerLink="/admin/moderation" class="kt-glass-pill px-3.5 py-2 rounded-xl font-semibold text-white">
                Kiểm duyệt SP
              </a>
              <a routerLink="/admin/finance" class="kt-btn kt-btn-gold kt-btn-sm">
                Quản lý công nợ →
              </a>
            } @else {
              <a routerLink="/vendor/orders" class="kt-glass-pill px-3.5 py-2 rounded-xl font-semibold text-white">
                Xử lý đơn hàng
              </a>
              <a routerLink="/vendor/products/new" class="kt-btn kt-btn-gold kt-btn-sm">
                + Đăng bán nông sản
              </a>
            }
          </div>
        </div>
      </section>

      <!-- LOADING SKELETON -->
      @if (loading()) {
        <div class="space-y-5" role="status" aria-label="Đang tải số liệu tổng quan">
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            @for (n of [1,2,3,4]; track n) {
              <div class="kt-card p-5 space-y-3 bg-white">
                <div class="h-8 w-8 kt-skeleton rounded-[9px]"></div>
                <div class="h-3.5 w-28 kt-skeleton"></div>
                <div class="h-8 w-40 kt-skeleton"></div>
              </div>
            }
          </div>
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div class="lg:col-span-7 kt-card p-6 h-72 kt-skeleton"></div>
            <div class="lg:col-span-5 kt-card p-6 h-72 kt-skeleton"></div>
          </div>
        </div>
      } @else if (error()) {
        <div role="alert" class="kt-card p-8 text-center space-y-3 bg-white">
          <p class="text-sm font-bold text-[#b42336]">Không tải được số liệu tổng quan từ máy chủ.</p>
          <p class="text-xs text-[#5c7368]">Vui lòng kiểm tra kết nối API và thử tải lại.</p>
          <button type="button" (click)="load()" class="kt-btn kt-btn-primary kt-btn-sm">Tải lại ngay</button>
        </div>
      } @else if (data(); as d) {

        <!-- ============================================================== -->
        <!-- ADMIN VIEW                                                     -->
        <!-- ============================================================== -->
        @if (admin) {
          <!-- Top 4 Executive Financial & Risk KPI Cards -->
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <a routerLink="/admin/finance/receivables" class="kt-kpi block group hover:border-[#0d5a37]">
              <span class="kt-kpi-label">Tổng tiền phải thu (AR)</span>
              <div class="kt-kpi-value font-mono">{{ money(adminFinance()?.totalAR ?? d.outstanding) }}</div>
              <p class="text-[11px] mt-1.5" [class.text-[#b42336]]="(adminFinance()?.overdueAR ?? 0) > 0" [class.text-[#5c7368]]="(adminFinance()?.overdueAR ?? 0) === 0">
                @if (adminFinance(); as fin) {
                  Quá hạn: <strong class="font-mono">{{ money(fin.overdueAR) }}</strong>
                } @else {
                  Công nợ người mua hiện hành
                }
              </p>
            </a>

            <a routerLink="/admin/finance/payables" class="kt-kpi block group hover:border-[#0d5a37]">
              <span class="kt-kpi-label">Tổng tiền phải trả NCC (AP)</span>
              <div class="kt-kpi-value font-mono">{{ money(adminFinance()?.totalAP ?? d.allocated) }}</div>
              <p class="text-[11px] text-[#5c7368] mt-1.5">
                {{ d.orders.toLocaleString('vi-VN') }} đơn con · {{ d.waiting.toLocaleString('vi-VN') }} đang xử lý
              </p>
            </a>

            <!-- Highlighted Gold-Bordered Pending Moderation Card -->
            <a routerLink="/admin/moderation" class="kt-kpi block border-[#e8c67a] bg-[#fffdf7] hover:border-[#c7932b] transition-colors">
              <div class="flex items-center justify-between gap-2">
                <span class="kt-kpi-label !text-[#9f7019]">Sản phẩm chờ duyệt</span>
                @if (d.pending > 0) {
                  <span class="w-2 h-2 rounded-full bg-[#c7932b]"></span>
                }
              </div>
              <div class="kt-kpi-value font-mono !text-[#0a3c26]">{{ d.pending.toLocaleString('vi-VN') }}</div>
              <span class="inline-block mt-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-[#fbf3df] text-[#9f7019]">
                {{ d.pending > 0 ? 'Cần rà soát kiểm duyệt' : 'Đã duyệt toàn bộ' }}
              </span>
            </a>

            <!-- Signature Midnight Forest Card: Credit Budget -->
            <a routerLink="/admin/credit-accounts" class="rounded-[14px] bg-[#062819] text-white p-5 border border-[#0a3c26] shadow-md block space-y-2.5">
              <span class="text-[11px] font-bold uppercase tracking-wider text-[#deb04e] block">Ngân sách tín dụng khả dụng</span>
              <strong class="text-xl sm:text-2xl font-extrabold font-mono text-white block">
                {{ money(adminFinance()?.creditBudgetAvailable ?? d.allocated) }}
              </strong>
              @if (adminFinance(); as fin) {
                <div class="space-y-1">
                  <div class="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                    <div class="h-full rounded-full bg-[#deb04e]" [style.width.%]="creditBudgetPercent()"></div>
                  </div>
                  <span class="text-[10.5px] text-[#b9d4c4] block">
                    Trần ngân sách: {{ money(fin.creditBudgetLimit) }} ({{ creditBudgetPercent() }}% khả dụng)
                  </span>
                </div>
              } @else {
                <span class="text-[11px] text-[#b9d4c4] block">Tiền đã phân bổ toàn sàn</span>
              }
            </a>
          </div>

          <!-- Middle Split Row: Dual AR/AP Cash Flow Chart + Live Inline Moderation Queue -->
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">

            <!-- Left 7 cols: AR vs AP Projected Cash Flow / Order Value Chart -->
            <div class="lg:col-span-7 kt-card bg-white p-5 sm:p-6 flex flex-col justify-between gap-4">
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 class="text-sm font-extrabold text-[#0a3c26]">
                    {{ (adminFinance()?.projectedCashFlow?.length ?? 0) > 0 ? 'Dự báo dòng tiền thu / chi (AR & AP)' : 'Giá trị các đơn hàng gần nhất' }}
                  </h2>
                  <p class="text-xs text-[#5c7368] mt-0.5">
                    {{ (adminFinance()?.projectedCashFlow?.length ?? 0) > 0
                      ? 'So sánh dự kiến thu từ người mua và dự kiến chi cho nhà cung cấp theo kỳ.'
                      : 'Biểu đồ giá trị đơn con mới nhất trên toàn sàn.' }}
                  </p>
                </div>
                @if ((adminFinance()?.projectedCashFlow?.length ?? 0) > 0) {
                  <div class="flex items-center gap-3 text-[11px] font-semibold text-[#5c7368]">
                    <span class="inline-flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full bg-[#137347]"></span>Thu (AR)</span>
                    <span class="inline-flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full bg-[#c7932b]"></span>Chi (AP)</span>
                  </div>
                }
              </div>

              @if ((adminFinance()?.projectedCashFlow?.length ?? 0) > 0) {
                <div class="pt-3 grid gap-3 items-end h-52" [style.grid-template-columns]="'repeat(' + adminFinance()!.projectedCashFlow.length + ', minmax(0, 1fr))'">
                  @for (row of adminFinance()!.projectedCashFlow; track row.period) {
                    <div class="flex flex-col items-center justify-end h-full gap-2">
                      <div class="w-full flex items-end justify-center gap-1.5 flex-1">
                        <div class="w-5 sm:w-6 bg-[#eef3ef] rounded-t-[6px] h-full flex items-end overflow-hidden" [title]="'Dự kiến thu: ' + money(row.expectedCollections)">
                          <div class="w-full bg-[#137347] rounded-t-[5px] transition-all duration-500" [style.height.%]="cashFlowHeight(row.expectedCollections)"></div>
                        </div>
                        <div class="w-5 sm:w-6 bg-[#f8f3e8] rounded-t-[6px] h-full flex items-end overflow-hidden" [title]="'Dự kiến chi: ' + money(row.expectedPayouts)">
                          <div class="w-full bg-[#c7932b] rounded-t-[5px] transition-all duration-500" [style.height.%]="cashFlowHeight(row.expectedPayouts)"></div>
                        </div>
                      </div>
                      <span class="text-[11px] font-semibold text-[#5c7368] text-center truncate max-w-full">{{ row.period }}</span>
                    </div>
                  }
                </div>
              } @else if (d.recent.length > 0) {
                <div class="pt-4 grid gap-2.5 items-end h-48" [style.grid-template-columns]="'repeat(' + d.recent.length + ', minmax(0, 1fr))'">
                  @for (row of recentChronological(); track row.orderNumber) {
                    <div class="flex flex-col items-center justify-end h-full gap-1.5 group">
                      <span class="text-[10px] font-mono font-bold text-[#0a3c26]">{{ compactMoney(row.totalVnd) }}</span>
                      <div class="w-full max-w-[38px] bg-[#edf2ee] rounded-t-[7px] flex-1 flex items-end overflow-hidden">
                        <div class="w-full rounded-t-[6px] transition-all duration-500" [style.height.%]="barHeight(row.totalVnd)" [ngClass]="barColor(row.status)"></div>
                      </div>
                      <span class="text-[10px] font-mono text-[#5c7368] truncate max-w-full">{{ shortOrderCode(row.orderNumber) }}</span>
                    </div>
                  }
                </div>
              } @else {
                <div class="py-16 text-center text-xs text-[#82968c]">Chưa có dữ liệu biểu đồ.</div>
              }
            </div>

            <!-- Right 5 cols: Live Inline Product Moderation Workstation Card -->
            <div class="lg:col-span-5 kt-card bg-white p-5 sm:p-6 flex flex-col justify-between gap-4">
              <div class="flex items-center justify-between gap-2">
                <div>
                  <h2 class="text-sm font-extrabold text-[#0a3c26]">Hàng chờ kiểm duyệt sản phẩm</h2>
                  <p class="text-xs text-[#5c7368] mt-0.5">Phê duyệt nhanh sản phẩm mới từ nhà cung cấp.</p>
                </div>
                <a routerLink="/admin/moderation" class="text-xs font-bold text-[#0d5a37] hover:underline shrink-0">
                  Xem tất cả ({{ d.pending }})
                </a>
              </div>

              <div class="space-y-3 flex-1">
                @for (row of pendingProducts(); track row.id) {
                  @let rev = row.revisions[0];
                  <div class="p-3 rounded-[12px] bg-[#faf8f3] border border-[#dce5de] flex items-center justify-between gap-3">
                    <div class="flex items-center gap-3 min-w-0">
                      @if (moderationThumb(rev); as imgUrl) {
                        <img [src]="imgUrl" [alt]="rev.name" class="w-12 h-12 rounded-[9px] object-cover border border-[#dce5de] shrink-0 bg-white" />
                      } @else {
                        <div class="w-12 h-12 rounded-[9px] bg-[#e7f3ec] text-[#0d5a37] flex items-center justify-center font-bold text-xs shrink-0">
                          SP
                        </div>
                      }
                      <div class="min-w-0">
                        <strong class="text-xs font-extrabold text-[#0a3c26] block truncate">{{ rev.name }}</strong>
                        <span class="text-[11px] font-mono font-semibold text-[#0d5a37] block">
                          {{ rev.unitPriceVnd.toLocaleString('vi-VN') }} ₫/{{ rev.saleUnit | saleUnit }} · MOQ {{ rev.minimumOrderQuantity }}
                        </span>
                        <span class="text-[10.5px] text-[#5c7368] block truncate">{{ row.vendor.displayName }}</span>
                      </div>
                    </div>

                    <div class="flex flex-col gap-1.5 shrink-0">
                      <button
                        type="button"
                        [disabled]="approvingId() === row.id"
                        (click)="quickApprove(row)"
                        class="px-3 py-1.5 rounded-[8px] bg-[#0d5a37] hover:bg-[#0a3c26] text-white text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {{ approvingId() === row.id ? 'Đang duyệt...' : 'Phê duyệt' }}
                      </button>
                      <a routerLink="/admin/moderation" class="px-3 py-1 rounded-[8px] border border-[#c2d2c7] bg-white hover:bg-[#f2f8f4] text-[#334a3f] text-[11px] font-semibold text-center">
                        Chi tiết
                      </a>
                    </div>
                  </div>
                } @empty {
                  <div class="py-10 text-center text-xs text-[#5c7368] bg-[#faf8f3] rounded-[12px] border border-dashed border-[#dce5de]">
                    Không còn sản phẩm nào chờ kiểm duyệt.
                  </div>
                }
              </div>
            </div>
          </div>

        } @else {

          <!-- ============================================================== -->
          <!-- VENDOR SAAS DASHBOARD VIEW                                     -->
          <!-- ============================================================== -->
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <a routerLink="/vendor/orders" class="kt-kpi block group hover:border-[#0d5a37] space-y-2.5">
              <div class="w-9 h-9 rounded-[10px] bg-[#e7f3ec] text-[#0d5a37] flex items-center justify-center">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"/></svg>
              </div>
              <div>
                <span class="kt-kpi-label">Đơn hàng</span>
                <div class="kt-kpi-value font-mono">{{ d.orders.toLocaleString('vi-VN') }}</div>
                <p class="text-[11px] text-[#5c7368] mt-1">Tổng đơn bán của trang trại</p>
              </div>
            </a>

            <a routerLink="/vendor/orders" class="kt-kpi block group hover:border-[#c7932b] space-y-2.5">
              <div class="w-9 h-9 rounded-[10px] bg-[#fbf3df] text-[#9f7019] flex items-center justify-center">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
              </div>
              <div>
                <span class="kt-kpi-label">Chờ xử lý</span>
                <div class="kt-kpi-value font-mono" [class.!text-[#9a5b08]]="d.waiting > 0">{{ d.waiting.toLocaleString('vi-VN') }}</div>
                <p class="text-[11px] text-[#5c7368] mt-1">Cần chuẩn bị hoặc giao vận</p>
              </div>
            </a>

            <a routerLink="/vendor/inventory" class="kt-kpi block group hover:border-[#b42336] space-y-2.5">
              <div class="w-9 h-9 rounded-[10px]" [ngClass]="d.lowStock > 0 ? 'bg-[#fef1f2] text-[#b42336]' : 'bg-[#e7f3ec] text-[#0d5a37]'" style="display:flex;align-items:center;justify-content:center;">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
              </div>
              <div>
                <span class="kt-kpi-label">Tồn dưới MOQ</span>
                <div class="kt-kpi-value font-mono" [class.!text-[#b42336]]="d.lowStock > 0">{{ d.lowStock.toLocaleString('vi-VN') }}</div>
                <p class="text-[11px] text-[#5c7368] mt-1">{{ d.pending }} sản phẩm đang chờ duyệt</p>
              </div>
            </a>

            <!-- Signature Deep Forest Card: Tiền đã phân bổ -->
            <a routerLink="/vendor/settlement" class="kt-card-forest p-5 block space-y-2.5">
              <div class="w-9 h-9 rounded-[10px] bg-white/12 text-[#deb04e] flex items-center justify-center">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
              </div>
              <div>
                <span class="text-[11px] font-bold uppercase tracking-wider text-[#deb04e] block">Tiền đã phân bổ</span>
                <strong class="text-xl sm:text-2xl font-extrabold font-mono text-white block mt-1">{{ money(d.allocated) }}</strong>
                <span class="text-[11px] text-[#cde0d4] block mt-1">Thu hồi công nợ: {{ collectionRate() }}%</span>
              </div>
            </a>
          </div>

          <!-- Vendor Dual Analytics Row: Column Bar Chart + SVG Donut Chart -->
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">

            <!-- Left 7 cols: Recent Orders Value Column Chart -->
            <div class="lg:col-span-7 kt-card bg-white p-5 sm:p-6 flex flex-col justify-between gap-4">
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 class="text-sm font-extrabold text-[#0a3c26]">Giá trị {{ d.recent.length }} đơn hàng gần nhất</h2>
                  <p class="text-xs text-[#5c7368] mt-0.5">Phân bổ giá trị từng đơn con theo thời gian gần đây.</p>
                </div>
                <div class="flex items-center gap-3 text-[11px] font-semibold text-[#5c7368]">
                  <span class="inline-flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full bg-[#0d5a37]"></span>Hoàn tất / Đã giao</span>
                  <span class="inline-flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full bg-[#c7932b]"></span>Chờ xử lý</span>
                </div>
              </div>

              @if (d.recent.length > 0) {
                <div class="pt-4 grid gap-2.5 items-end h-48" [style.grid-template-columns]="'repeat(' + d.recent.length + ', minmax(0, 1fr))'">
                  @for (row of recentChronological(); track row.orderNumber) {
                    <div class="flex flex-col items-center justify-end h-full gap-1.5 group">
                      <span class="text-[10px] font-mono font-bold text-[#0a3c26] opacity-80 group-hover:opacity-100 truncate max-w-full" [title]="money(row.totalVnd)">
                        {{ compactMoney(row.totalVnd) }}
                      </span>
                      <div class="w-full max-w-[40px] bg-[#edf2ee] rounded-t-[8px] flex-1 flex items-end overflow-hidden">
                        <div
                          class="w-full rounded-t-[7px] transition-all duration-500"
                          [style.height.%]="barHeight(row.totalVnd)"
                          [ngClass]="barColor(row.status)"
                          [title]="row.orderNumber + ' · ' + money(row.totalVnd)"
                        ></div>
                      </div>
                      <span class="text-[10px] font-mono text-[#5c7368] truncate max-w-full" [title]="row.orderNumber">
                        {{ shortOrderCode(row.orderNumber) }}
                      </span>
                    </div>
                  }
                </div>
              } @else {
                <div class="py-14 text-center text-xs text-[#82968c]">Chưa có dữ liệu đơn hàng gần nhất.</div>
              }
            </div>

            <!-- Right 5 cols: SVG Donut Chart + Cashflow Breakdown -->
            <div class="lg:col-span-5 kt-card bg-white p-5 sm:p-6 flex flex-col justify-between gap-5">
              <div>
                <h2 class="text-sm font-extrabold text-[#0a3c26]">Cơ cấu dòng tiền & thu hồi công nợ</h2>
                <p class="text-xs text-[#5c7368] mt-0.5">Tỷ trọng thực tế giữa phân bổ, công nợ đã thu và còn phải thu.</p>
              </div>

              <div class="flex flex-col sm:flex-row items-center gap-6">
                <!-- SVG Donut Ring -->
                <div class="relative w-32 h-32 shrink-0">
                  <svg viewBox="0 0 120 120" class="w-full h-full -rotate-90">
                    <circle cx="60" cy="60" r="44" fill="none" stroke="#edf2ee" stroke-width="14" />
                    @for (seg of donutSegments(); track seg.label) {
                      <circle
                        cx="60"
                        cy="60"
                        r="44"
                        fill="none"
                        [attr.stroke]="seg.color"
                        stroke-width="14"
                        [attr.stroke-dasharray]="seg.dashArray"
                        [attr.stroke-dashoffset]="seg.dashOffset"
                        stroke-linecap="butt"
                      />
                    }
                  </svg>
                  <div class="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span class="text-[10px] font-semibold text-[#5c7368]">Thu hồi</span>
                    <strong class="text-lg font-extrabold font-mono text-[#0a3c26]">{{ collectionRate() }}%</strong>
                  </div>
                </div>

                <!-- Legend Bars -->
                <div class="flex-1 w-full space-y-3 text-xs">
                  @for (item of financialBreakdown(); track item.label) {
                    <div class="space-y-1">
                      <div class="flex items-center justify-between gap-2">
                        <span class="font-semibold text-[#334a3f] flex items-center gap-1.5">
                          <span class="w-2 h-2 rounded-full shrink-0" [style.background]="item.color"></span>
                          <span>{{ item.label }}</span>
                        </span>
                        <strong class="font-mono font-bold text-[#0a3c26]">{{ money(item.value) }}</strong>
                      </div>
                      <div class="h-1.5 w-full rounded-full bg-[#edf2ee] overflow-hidden">
                        <div class="h-full rounded-full transition-all duration-500" [style.width.%]="item.pct" [style.background]="item.color"></div>
                      </div>
                    </div>
                  }
                </div>
              </div>
            </div>
          </div>
        }

        <!-- ============================================================== -->
        <!-- RECENT ORDERS / TRANSACTIONS CLEAN SAAS TABLE                  -->
        <!-- ============================================================== -->
        <div class="kt-card bg-white overflow-hidden">
          <div class="px-5 py-4 border-b border-[#edf2ee] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 class="text-sm font-extrabold text-[#0a3c26]">
                {{ admin ? 'Đơn hàng & giao dịch B2B gần đây' : 'Đơn hàng mới nhất' }}
              </h2>
            </div>
            <a [routerLink]="admin ? '/admin/transactions' : '/vendor/orders'" class="text-xs font-bold text-[#0d5a37] hover:underline">
              {{ admin ? 'Xem giám sát giao dịch →' : 'Mở danh sách đơn hàng →' }}
            </a>
          </div>

          <div class="overflow-x-auto">
            <table class="kt-table">
              <thead>
                <tr>
                  <th>Mã đơn hàng</th>
                  <th>Nhà cung cấp</th>
                  <th>Thời gian tạo</th>
                  <th class="text-center">Trạng thái</th>
                  <th class="text-right">Tổng giá trị</th>
                </tr>
              </thead>
              <tbody>
                @for (row of d.recent; track row.orderNumber) {
                  <tr>
                    <td class="font-mono font-bold text-[#0a3c26] whitespace-nowrap">{{ row.orderNumber }}</td>
                    <td class="font-medium text-[#334a3f]">{{ row.vendor.displayName }}</td>
                    <td class="font-mono text-xs text-[#5c7368] whitespace-nowrap">{{ row.createdAt | date: 'dd/MM/yyyy HH:mm' }}</td>
                    <td class="text-center">
                      <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold" [ngClass]="statusPillClass(row.status)">
                        <span class="w-1.5 h-1.5 rounded-full" [ngClass]="statusDotClass(row.status)"></span>
                        <span>{{ labels[row.status] || row.status }}</span>
                      </span>
                    </td>
                    <td class="text-right font-mono font-extrabold text-[#0a3c26] whitespace-nowrap">
                      {{ money(row.totalVnd) }}
                    </td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="5" class="py-10 text-center text-xs text-[#82968c]">Chưa có đơn hàng nào được ghi nhận.</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }
    </div>
  `
})
export class OverviewComponent {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly adminApi = inject(AdminApiService);
  private readonly debtApi = inject(DebtApiService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly admin = this.auth.currentUser()?.role.toUpperCase() === 'ADMIN';
  readonly vendorDisplayName = computed(() => {
    const u = this.auth.currentUser();
    return u?.vendorProfile?.displayName || u?.organizationName || u?.fullName || '';
  });

  readonly loading = signal(true);
  readonly error = signal(false);
  readonly data = signal<OverviewData | null>(null);
  readonly adminFinance = signal<AdminDebtSummary | null>(null);
  readonly pendingProducts = signal<PendingModerationRow[]>([]);
  readonly previewUrls = signal<Record<string, string>>({});
  readonly approvingId = signal<string | null>(null);

  readonly recentChronological = computed(() => [...(this.data()?.recent ?? [])].reverse());

  readonly maxRecentValue = computed(() => {
    const rows = this.data()?.recent ?? [];
    return Math.max(...rows.map(r => r.totalVnd), 1);
  });

  readonly maxCashFlowValue = computed(() => {
    const rows = this.adminFinance()?.projectedCashFlow ?? [];
    return Math.max(...rows.flatMap(r => [r.expectedCollections, r.expectedPayouts]), 1);
  });

  readonly creditBudgetPercent = computed(() => {
    const fin = this.adminFinance();
    if (!fin || fin.creditBudgetLimit <= 0) return 0;
    return Math.min(100, Math.round((fin.creditBudgetAvailable / fin.creditBudgetLimit) * 100));
  });

  readonly collectionRate = computed(() => {
    const d = this.data();
    if (!d) return 0;
    const totalDebt = d.collected + d.outstanding;
    if (totalDebt <= 0) return 100;
    return Math.round((d.collected / totalDebt) * 100);
  });

  readonly financialBreakdown = computed(() => {
    const d = this.data();
    if (!d) return [];
    const maxVal = Math.max(d.allocated, d.collected, d.outstanding, d.refunded, 1);
    return [
      { label: 'Tiền đã phân bổ', value: d.allocated, color: '#0a3c26', pct: Math.max(4, Math.round((d.allocated / maxVal) * 100)) },
      { label: 'Công nợ đã thu', value: d.collected, color: '#1a8a56', pct: d.collected > 0 ? Math.max(4, Math.round((d.collected / maxVal) * 100)) : 0 },
      { label: 'Còn phải thu', value: d.outstanding, color: '#c7932b', pct: d.outstanding > 0 ? Math.max(4, Math.round((d.outstanding / maxVal) * 100)) : 0 },
      { label: 'Đã hoàn tiền', value: d.refunded, color: '#b42336', pct: d.refunded > 0 ? Math.max(4, Math.round((d.refunded / maxVal) * 100)) : 0 }
    ];
  });

  readonly donutSegments = computed(() => {
    const d = this.data();
    if (!d) return [];
    const circumference = 2 * Math.PI * 44;
    const items = [
      { label: 'Đã thu', value: d.collected, color: '#1a8a56' },
      { label: 'Phân bổ', value: d.allocated, color: '#0a3c26' },
      { label: 'Phải thu', value: d.outstanding, color: '#c7932b' },
      { label: 'Hoàn tiền', value: d.refunded, color: '#b42336' }
    ].filter(i => i.value > 0);
    const total = items.reduce((sum, i) => sum + i.value, 0);
    if (total <= 0) return [];

    let offset = 0;
    return items.map(item => {
      const length = (item.value / total) * circumference;
      const seg = {
        label: item.label,
        color: item.color,
        dashArray: `${length} ${circumference - length}`,
        dashOffset: `${-offset}`
      };
      offset += length;
      return seg;
    });
  });

  readonly labels: Record<string, string> = {
    PAID: 'Đã thanh toán',
    FINANCIAL_AUTHORIZED: 'Đủ điều kiện tài chính',
    COMPLETED: 'Hoàn tất',
    READY_TO_SHIP: 'Sẵn sàng giao',
    SHIPPED: 'Đang giao',
    DELIVERED: 'Đã giao',
    PREPARING: 'Đang chuẩn bị',
    CANCELLED: 'Đã hủy',
    PENDING_PAYMENT: 'Chờ thanh toán',
    AWAITING_CONFIRMATION: 'Chờ xác nhận'
  };

  constructor() {
    this.destroyRef.onDestroy(() => this.clearPreviews());
    this.load();
  }

  private clearPreviews(): void {
    Object.values(this.previewUrls()).forEach(url => URL.revokeObjectURL(url));
    this.previewUrls.set({});
  }

  load(): void {
    this.loading.set(true);
    this.error.set(false);

    const overview$ = this.http
      .get<{ data: OverviewData }>(`${environment.apiUrl}/overview`)
      .pipe(map(r => r.data), catchError(() => of(null)));

    if (!this.admin) {
      overview$.subscribe(result => {
        this.loading.set(false);
        if (!result) {
          this.error.set(true);
          this.data.set(null);
          return;
        }
        this.data.set(result);
      });
      return;
    }

    forkJoin({
      overview: overview$,
      finance: this.debtApi.getAdminDebtsSummary().pipe(catchError(() => of(null))),
      moderation: this.adminApi.listProducts({ page: 1, limit: 3, reviewStatus: 'PENDING_REVIEW' }).pipe(catchError(() => of(null)))
    }).subscribe(({ overview, finance, moderation }) => {
      this.loading.set(false);
      if (!overview) {
        this.error.set(true);
        this.data.set(null);
        return;
      }
      this.data.set(overview);
      this.adminFinance.set(finance);
      const rows = (moderation?.items ?? []) as PendingModerationRow[];
      this.pendingProducts.set(rows);
      this.loadModerationImages(rows);
    });
  }

  private loadModerationImages(rows: PendingModerationRow[]): void {
    this.clearPreviews();
    for (const row of rows) {
      const img = row.revisions?.[0]?.images?.[0];
      if (!img || img.storageKey.startsWith('http://') || img.storageKey.startsWith('https://')) continue;
      this.adminApi.getReviewImage(row.id, img.id).subscribe({
        next: blob => {
          if (this.destroyRef.destroyed) return;
          this.previewUrls.update(prev => ({ ...prev, [img.id]: URL.createObjectURL(blob) }));
        },
        error: () => {}
      });
    }
  }

  moderationThumb(rev: PendingModerationRow['revisions'][0]): string | null {
    const img = rev?.images?.[0];
    if (!img) return null;
    if (img.storageKey.startsWith('http://') || img.storageKey.startsWith('https://')) return img.storageKey;
    return this.previewUrls()[img.id] || null;
  }

  quickApprove(row: PendingModerationRow): void {
    const rev = row.revisions?.[0];
    if (!rev || this.approvingId()) return;
    this.approvingId.set(row.id);
    this.adminApi.decideProductRevision(row.id, rev.id, 'APPROVE').subscribe({
      next: () => {
        this.toast.success(`Đã phê duyệt niêm yết "${rev.name}".`, 'Kiểm duyệt nhanh');
        this.approvingId.set(null);
        this.load();
      },
      error: () => {
        this.toast.error('Không thể phê duyệt ngay lúc này. Vui lòng mở trang Kiểm duyệt.', 'Lỗi');
        this.approvingId.set(null);
      }
    });
  }

  barHeight(value: number): number {
    return Math.max(12, Math.round((value / this.maxRecentValue()) * 100));
  }

  cashFlowHeight(value: number): number {
    if (value <= 0) return 4;
    return Math.max(10, Math.round((value / this.maxCashFlowValue()) * 100));
  }

  barColor(status: string): string {
    if (status === 'COMPLETED' || status === 'DELIVERED') return 'bg-[#0d5a37] group-hover:bg-[#0a3c26]';
    if (status === 'CANCELLED') return 'bg-[#d49aa2]';
    if (status === 'PENDING_PAYMENT' || status === 'AWAITING_CONFIRMATION') return 'bg-[#c7932b]';
    return 'bg-[#1a8a56] group-hover:bg-[#0d5a37]';
  }

  statusPillClass(status: string): string {
    switch (status) {
      case 'COMPLETED':
      case 'DELIVERED':
      case 'PAID':
      case 'FINANCIAL_AUTHORIZED':
        return 'bg-[#e9f6ef] text-[#0d5a37]';
      case 'PREPARING':
      case 'READY_TO_SHIP':
      case 'SHIPPED':
        return 'bg-[#eef7fd] text-[#0e5a8a]';
      case 'PENDING_PAYMENT':
      case 'AWAITING_CONFIRMATION':
        return 'bg-[#fef6e6] text-[#9a5b08]';
      case 'CANCELLED':
        return 'bg-[#fef1f2] text-[#b42336]';
      default:
        return 'bg-[#f1f4f2] text-[#334a3f]';
    }
  }

  statusDotClass(status: string): string {
    switch (status) {
      case 'COMPLETED':
      case 'DELIVERED':
      case 'PAID':
      case 'FINANCIAL_AUTHORIZED':
        return 'bg-[#137347]';
      case 'PREPARING':
      case 'READY_TO_SHIP':
      case 'SHIPPED':
        return 'bg-[#0e5a8a]';
      case 'PENDING_PAYMENT':
      case 'AWAITING_CONFIRMATION':
        return 'bg-[#c7932b]';
      case 'CANCELLED':
        return 'bg-[#b42336]';
      default:
        return 'bg-[#5c7368]';
    }
  }

  shortOrderCode(orderNumber: string): string {
    const parts = orderNumber.split('-');
    return parts.length > 1 ? parts[parts.length - 1] : orderNumber.slice(-6);
  }

  compactMoney(value: number): string {
    if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)}tỷ`;
    if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}tr`;
    if (value >= 1_000) return `${Math.round(value / 1_000)}k`;
    return `${value}`;
  }

  money(value: number): string {
    return `${(value ?? 0).toLocaleString('vi-VN')} ₫`;
  }
}
