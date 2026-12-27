import { Component, computed, input, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DemandForecastRow, DemandHistoryPoint } from '../../../core/services/demand-forecast-api.service';

interface ChartPoint {
  index: number;
  kind: 'HISTORY' | 'FORECAST';
  weekLabel: string;
  weekStart: string;
  x: number;
  yActual: number | null;
  yP10: number | null;
  yP50: number | null;
  yP90: number | null;
  yCommitted: number | null;
  actualKg: number | null;
  demoKg: number;
  simKg: number;
  p10: number | null;
  p50: number | null;
  p90: number | null;
  committedKg: number | null;
  expectedAdditionalKg: number | null;
  horizonH?: number;
  method?: string;
  status?: string;
}

@Component({
  selector: 'app-demand-forecast-chart',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="space-y-4">
      @if (restricted()) {
        <div class="rounded-2xl border border-amber-200 bg-amber-50/80 p-6 text-center space-y-2">
          <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-bold">
            Hạn chế công bố thị trường (&lt; 3 nhà cung cấp)
          </div>
          <p class="text-sm font-semibold text-amber-950">
            Biểu đồ và lịch sử 12 tuần của chuỗi thị trường này không được hiển thị để tránh suy ngược doanh số nhà cung cấp khác.
          </p>
          <p class="text-xs text-amber-800">
            Hệ thống chỉ công bố chuỗi thị trường khi có tối thiểu 3 nhà cung cấp đóng góp đơn hợp lệ trong 13 tuần trước mốc chốt.
          </p>
        </div>
      } @else if (points().length === 0) {
        <div class="rounded-2xl border border-[#dce5de] bg-[#faf8f3] p-6 text-center text-sm text-[#5c7368]">
          Chưa có chuỗi dữ liệu lịch sử hoặc dự báo cho lựa chọn hiện tại.
        </div>
      } @else {
        <!-- Chart Header & Legend -->
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-4 text-xs text-[#334a3f]">
            <span class="inline-flex items-center gap-1.5 font-semibold">
              <span class="w-3 h-0.5 bg-[#0a3c26] inline-block"></span>
              Lịch sử đặt hàng 12 tuần (kg)
            </span>
            <span class="inline-flex items-center gap-1.5 font-semibold">
              <span class="w-3 h-0.5 bg-[#137347] border-b border-dashed inline-block"></span>
              Dự báo trung vị P50 (kg)
            </span>
            <span class="inline-flex items-center gap-1.5 font-semibold">
              <span class="w-3 h-2.5 rounded-xs bg-[#137347]/20 border border-[#137347]/40 inline-block"></span>
              Khoảng tin cậy P10–P90
            </span>
            <span class="inline-flex items-center gap-1.5 font-semibold">
              <span class="w-2.5 h-2.5 rounded-xs bg-[#c7932b] inline-block"></span>
              Đã đặt trước (C)
            </span>
          </div>

          <button
            type="button"
            (click)="showDataTable.update((v) => !v)"
            class="text-xs font-bold text-[#0d5a37] hover:text-[#0a3c26] underline underline-offset-4 cursor-pointer"
          >
            {{ showDataTable() ? 'Ẩn bảng số liệu' : 'Xem bảng số liệu' }}
          </button>
        </div>

        <!-- SVG Chart Container -->
        <div class="relative rounded-2xl border border-[#e3ebe5] bg-white p-3 sm:p-4 overflow-x-auto">
          <svg
            [attr.viewBox]="'0 0 ' + svgWidth + ' ' + svgHeight"
            class="w-full min-w-[640px] h-auto select-none"
            role="img"
            [attr.aria-label]="'Biểu đồ nhu cầu 12 tuần lịch sử và 4 tuần dự báo cho ' + title()"
          >
            <!-- Horizontal Grid & Y Axis -->
            @for (tick of yTicks(); track tick.value) {
              <line
                [attr.x1]="padLeft"
                [attr.x2]="svgWidth - padRight"
                [attr.y1]="tick.y"
                [attr.y2]="tick.y"
                stroke="#edf2ee"
                stroke-width="1"
              />
              <text
                [attr.x]="padLeft - 8"
                [attr.y]="tick.y + 4"
                text-anchor="end"
                class="fill-[#6b8175] text-[10px] font-medium"
              >
                {{ formatKgShort(tick.value) }}
              </text>
            }

            <!-- Forecast Region Background Tint -->
            @if (dividerX() !== null) {
              <rect
                [attr.x]="dividerX()!"
                [attr.y]="padTop"
                [attr.width]="svgWidth - padRight - dividerX()!"
                [attr.height]="plotHeight"
                fill="#f2f9f5"
                opacity="0.7"
              />
              <line
                [attr.x1]="dividerX()!"
                [attr.x2]="dividerX()!"
                [attr.y1]="padTop"
                [attr.y2]="padTop + plotHeight"
                stroke="#0d5a37"
                stroke-width="1.5"
                stroke-dasharray="5 4"
              />
              <text
                [attr.x]="dividerX()! + 6"
                [attr.y]="padTop + 13"
                class="fill-[#0d5a37] text-[10px] font-bold"
              >
                Mốc chốt T ({{ originWeekStart() || '21/12/2026' }}) · Dự báo 4 tuần →
              </text>
            }

            <!-- P10-P90 Shaded Band -->
            @if (bandPath()) {
              <path [attr.d]="bandPath()" fill="#137347" fill-opacity="0.16" />
              <path [attr.d]="p90LinePath()" fill="none" stroke="#137347" stroke-opacity="0.35" stroke-width="1" stroke-dasharray="3 3" />
              <path [attr.d]="p10LinePath()" fill="none" stroke="#137347" stroke-opacity="0.35" stroke-width="1" stroke-dasharray="3 3" />
            }

            <!-- Committed Bars for Forecast Weeks -->
            @for (pt of forecastPoints(); track pt.index) {
              @if (pt.yCommitted !== null && (pt.committedKg ?? 0) > 0) {
                <rect
                  [attr.x]="pt.x - 10"
                  [attr.y]="pt.yCommitted"
                  width="20"
                  [attr.height]="Math.max(2, padTop + plotHeight - pt.yCommitted)"
                  rx="3"
                  fill="#c7932b"
                  fill-opacity="0.78"
                />
              }
            }

            <!-- History Line -->
            @if (historyLinePath()) {
              <path
                [attr.d]="historyLinePath()"
                fill="none"
                stroke="#0a3c26"
                stroke-width="2.5"
                stroke-linejoin="round"
                stroke-linecap="round"
              />
            }

            <!-- Bridge dashed line from last history to first P50 -->
            @if (bridgePath()) {
              <path
                [attr.d]="bridgePath()"
                fill="none"
                stroke="#137347"
                stroke-width="1.5"
                stroke-dasharray="4 3"
                opacity="0.65"
              />
            }

            <!-- P50 Forecast Line -->
            @if (p50LinePath()) {
              <path
                [attr.d]="p50LinePath()"
                fill="none"
                stroke="#137347"
                stroke-width="2.75"
                stroke-linejoin="round"
                stroke-linecap="round"
              />
            }

            <!-- Interactive Points & X Labels -->
            @for (pt of points(); track pt.index) {
              <!-- Hover target column -->
              <rect
                [attr.x]="pt.x - 18"
                [attr.y]="padTop"
                width="36"
                [attr.height]="plotHeight"
                fill="transparent"
                class="cursor-pointer"
                tabindex="0"
                (mouseenter)="hoveredPoint.set(pt)"
                (focus)="hoveredPoint.set(pt)"
                (mouseleave)="hoveredPoint.set(null)"
              />

              <!-- Active highlight vertical line -->
              @if (hoveredPoint()?.index === pt.index) {
                <line
                  pointer-events="none"
                  [attr.x1]="pt.x"
                  [attr.x2]="pt.x"
                  [attr.y1]="padTop"
                  [attr.y2]="padTop + plotHeight"
                  stroke="#0a3c26"
                  stroke-opacity="0.25"
                  stroke-width="1"
                />
              }

              <!-- History dot -->
              @if (pt.kind === 'HISTORY' && pt.yActual !== null) {
                <circle
                  pointer-events="none"
                  [attr.cx]="pt.x"
                  [attr.cy]="pt.yActual"
                  [attr.r]="hoveredPoint()?.index === pt.index ? 5.5 : 3.5"
                  fill="#0a3c26"
                  stroke="#ffffff"
                  stroke-width="1.5"
                />
              }

              <!-- Forecast P50 dot -->
              @if (pt.kind === 'FORECAST' && pt.yP50 !== null) {
                <circle
                  pointer-events="none"
                  [attr.cx]="pt.x"
                  [attr.cy]="pt.yP50"
                  [attr.r]="hoveredPoint()?.index === pt.index ? 6 : 4.5"
                  fill="#137347"
                  stroke="#ffffff"
                  stroke-width="2"
                />
              }

              <!-- X axis label -->
              <text
                [attr.x]="pt.x"
                [attr.y]="svgHeight - 14"
                text-anchor="middle"
                [class]="pt.kind === 'FORECAST' ? 'fill-[#0d5a37] text-[10px] font-bold' : 'fill-[#6b8175] text-[10px] font-medium'"
              >
                {{ pt.weekLabel }}
              </text>
            }
          </svg>

          <!-- Interactive Tooltip Panel -->
          @if (hoveredPoint(); as pt) {
            <div class="mt-3 rounded-xl border border-[#dce5de] bg-[#faf8f3] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div class="space-y-0.5">
                <span class="font-extrabold text-[#0a3c26]">
                  {{ pt.kind === 'HISTORY' ? 'Lịch sử tuần ' + formatDateVi(pt.weekStart) : 'Dự báo tuần T+' + pt.horizonH + ' (' + formatDateVi(pt.weekStart) + ')' }}
                </span>
                @if (pt.kind === 'FORECAST' && pt.method) {
                  <span class="ml-2 px-2 py-0.5 rounded-full bg-[#e7f3ec] text-[#0a3c26] text-[10px] font-bold">
                    {{ pt.method }}
                  </span>
                }
              </div>

              @if (pt.kind === 'HISTORY') {
                <div class="flex flex-wrap items-center gap-4 kt-num">
                  <span>Tổng đặt: <strong class="text-[#0a3c26]">{{ formatKg(pt.actualKg) }}</strong></span>
                </div>
              } @else {
                <div class="flex flex-wrap items-center gap-4 kt-num">
                  <span>Đã đặt trước (C): <strong class="text-[#9f7019]">{{ formatKg(pt.committedKg) }}</strong></span>
                  <span>Dự kiến thêm: <strong class="text-[#0d5a37]">{{ formatKg(pt.expectedAdditionalKg) }}</strong></span>
                  <span>Trung vị P50: <strong class="text-[#0a3c26]">{{ formatKg(pt.p50) }}</strong></span>
                  <span class="text-[#5c7368]">Khoảng P10–P90: <strong>{{ formatKg(pt.p10) }} – {{ formatKg(pt.p90) }}</strong></span>
                </div>
              }
            </div>
          }
        </div>

        <!-- Accessible Equivalent Table -->
        @if (showDataTable()) {
          <div class="kt-table-wrap overflow-x-auto">
            <table class="kt-table text-xs">
              <thead>
                <tr>
                  <th>Tuần bắt đầu</th>
                  <th>Loại mốc</th>
                  <th class="text-right">Thực tế / P50 (kg)</th>
                  <th class="text-right">Đã đặt trước C (kg)</th>
                  <th class="text-right">Dự kiến thêm (kg)</th>
                  <th class="text-right">Khoảng P10–P90 (kg)</th>
                  <th>Nguồn / Phương pháp</th>
                </tr>
              </thead>
              <tbody>
                @for (pt of points(); track pt.index) {
                  <tr>
                    <td class="font-semibold text-[#0a3c26] kt-num">{{ formatDateVi(pt.weekStart) }}</td>
                    <td>
                      @if (pt.kind === 'HISTORY') {
                        <span class="px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 font-semibold">Lịch sử</span>
                      } @else {
                        <span class="px-2 py-0.5 rounded-full bg-[#e7f3ec] text-[#0a3c26] font-bold">Dự báo T+{{ pt.horizonH }}</span>
                      }
                    </td>
                    <td class="text-right font-bold kt-num">
                      {{ pt.kind === 'HISTORY' ? formatKg(pt.actualKg) : formatKg(pt.p50) }}
                    </td>
                    <td class="text-right kt-num text-[#9f7019]">
                      {{ pt.kind === 'FORECAST' ? formatKg(pt.committedKg) : '—' }}
                    </td>
                    <td class="text-right kt-num text-[#0d5a37]">
                      {{ pt.kind === 'FORECAST' ? formatKg(pt.expectedAdditionalKg) : '—' }}
                    </td>
                    <td class="text-right kt-num text-[#5c7368]">
                      @if (pt.kind === 'FORECAST' && pt.p10 !== null && pt.p90 !== null) {
                        {{ formatKg(pt.p10) }} – {{ formatKg(pt.p90) }}
                      } @else {
                        —
                      }
                    </td>
                    <td class="text-[#5c7368]">
                      @if (pt.kind === 'HISTORY') {
                        Lịch sử giao dịch
                      } @else {
                        {{ pt.method || '—' }}
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      }
    </div>
  `,
})
export class DemandForecastChartComponent {
  readonly Math = Math;

  readonly title = input<string>('Nông sản');
  readonly originWeekStart = input<string | null>(null);
  readonly restricted = input<boolean>(false);
  readonly history12w = input<DemandHistoryPoint[]>([]);
  readonly forecasts4w = input<DemandForecastRow[]>([]);

  readonly hoveredPoint = signal<ChartPoint | null>(null);
  readonly showDataTable = signal<boolean>(false);

  readonly svgWidth = 820;
  readonly svgHeight = 290;
  readonly padLeft = 58;
  readonly padRight = 24;
  readonly padTop = 26;
  readonly padBottom = 38;
  readonly plotHeight = this.svgHeight - this.padTop - this.padBottom;
  readonly plotWidth = this.svgWidth - this.padLeft - this.padRight;

  readonly maxY = computed(() => {
    const vals: number[] = [];
    for (const h of this.history12w()) {
      if (h.orderedQtyKg !== null) vals.push(h.orderedQtyKg);
    }
    for (const f of this.forecasts4w()) {
      if (f.p90 !== null) vals.push(f.p90);
      if (f.p50 !== null) vals.push(f.p50);
      if (f.committedQtyKg !== null) vals.push(f.committedQtyKg);
    }
    const rawMax = vals.length > 0 ? Math.max(...vals, 10) : 100;
    return Math.ceil((rawMax * 1.15) / 10) * 10;
  });

  readonly yTicks = computed(() => {
    const max = this.maxY();
    return [0, 0.25, 0.5, 0.75, 1].map((ratio) => {
      const value = Math.round(max * ratio);
      const y = this.padTop + this.plotHeight * (1 - ratio);
      return { value, y };
    });
  });

  readonly points = computed<ChartPoint[]>(() => {
    const hist = this.history12w();
    const fcs = this.forecasts4w();
    const total = hist.length + fcs.length;
    if (total === 0) return [];

    const max = this.maxY();
    const yScale = (v: number | null) =>
      v === null ? null : this.padTop + this.plotHeight - (Math.max(0, v) / max) * this.plotHeight;
    const stepX = total > 1 ? this.plotWidth / (total - 1) : 0;

    const out: ChartPoint[] = [];
    hist.forEach((h, i) => {
      out.push({
        index: i,
        kind: 'HISTORY',
        weekLabel: this.shortWeekLabel(h.weekStart),
        weekStart: h.weekStart ?? '',
        x: this.padLeft + i * stepX,
        yActual: yScale(h.orderedQtyKg),
        yP10: null,
        yP50: null,
        yP90: null,
        yCommitted: null,
        actualKg: h.orderedQtyKg,
        demoKg: h.demoQtyKg,
        simKg: h.simQtyKg,
        p10: null,
        p50: null,
        p90: null,
        committedKg: null,
        expectedAdditionalKg: null,
      });
    });

    fcs.forEach((f, j) => {
      const idx = hist.length + j;
      out.push({
        index: idx,
        kind: 'FORECAST',
        weekLabel: `T+${f.horizonH}`,
        weekStart: f.targetWeekStart ?? '',
        x: this.padLeft + idx * stepX,
        yActual: null,
        yP10: yScale(f.p10),
        yP50: yScale(f.p50),
        yP90: yScale(f.p90),
        yCommitted: yScale(f.committedQtyKg),
        actualKg: null,
        demoKg: f.committedDemoQtyKg ?? 0,
        simKg: f.committedSimQtyKg ?? 0,
        p10: f.p10,
        p50: f.p50,
        p90: f.p90,
        committedKg: f.committedQtyKg,
        expectedAdditionalKg: f.expectedAdditionalKg,
        horizonH: f.horizonH,
        method: f.method,
        status: f.status,
      });
    });

    return out;
  });

  readonly historyPoints = computed(() => this.points().filter((p) => p.kind === 'HISTORY'));
  readonly forecastPoints = computed(() => this.points().filter((p) => p.kind === 'FORECAST'));

  readonly dividerX = computed<number | null>(() => {
    const h = this.historyPoints();
    const f = this.forecastPoints();
    if (h.length === 0 || f.length === 0) return null;
    return (h[h.length - 1]!.x + f[0]!.x) / 2;
  });

  readonly historyLinePath = computed(() => {
    const pts = this.historyPoints().filter((p) => p.yActual !== null);
    if (pts.length === 0) return '';
    return pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.yActual!.toFixed(1)}`).join(' ');
  });

  readonly bridgePath = computed(() => {
    const hPts = this.historyPoints().filter((p) => p.yActual !== null);
    const fPts = this.forecastPoints().filter((p) => p.yP50 !== null);
    if (hPts.length === 0 || fPts.length === 0) return '';
    const lastH = hPts[hPts.length - 1]!;
    const firstF = fPts[0]!;
    return `M ${lastH.x.toFixed(1)} ${lastH.yActual!.toFixed(1)} L ${firstF.x.toFixed(1)} ${firstF.yP50!.toFixed(1)}`;
  });

  readonly p50LinePath = computed(() => {
    const pts = this.forecastPoints().filter((p) => p.yP50 !== null);
    if (pts.length === 0) return '';
    return pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.yP50!.toFixed(1)}`).join(' ');
  });

  readonly p90LinePath = computed(() => {
    const pts = this.forecastPoints().filter((p) => p.yP90 !== null);
    if (pts.length === 0) return '';
    return pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.yP90!.toFixed(1)}`).join(' ');
  });

  readonly p10LinePath = computed(() => {
    const pts = this.forecastPoints().filter((p) => p.yP10 !== null);
    if (pts.length === 0) return '';
    return pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.yP10!.toFixed(1)}`).join(' ');
  });

  readonly bandPath = computed(() => {
    const pts = this.forecastPoints().filter((p) => p.yP10 !== null && p.yP90 !== null);
    if (pts.length < 2) return '';
    const upper = pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.yP90!.toFixed(1)}`).join(' ');
    const lower = [...pts]
      .reverse()
      .map((p) => `L ${p.x.toFixed(1)} ${p.yP10!.toFixed(1)}`)
      .join(' ');
    return `${upper} ${lower} Z`;
  });

  shortWeekLabel(isoDate: string | null): string {
    if (!isoDate) return '—';
    const parts = isoDate.split('-');
    if (parts.length !== 3) return isoDate;
    return `${parts[2]}/${parts[1]}`;
  }

  formatDateVi(isoDate: string | null): string {
    if (!isoDate) return '—';
    const parts = isoDate.split('-');
    if (parts.length !== 3) return isoDate;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }

  formatKg(val: number | null | undefined): string {
    if (val === null || val === undefined || Number.isNaN(val)) return '—';
    return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(val)} kg`;
  }

  formatKgShort(val: number): string {
    if (val >= 1000) {
      return `${(val / 1000).toFixed(val % 1000 === 0 ? 0 : 1)}t`;
    }
    return `${val}`;
  }
}
