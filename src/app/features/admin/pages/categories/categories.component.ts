import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { AdminApiService } from '../../../../core/services/admin-api.service';
import {
  CommodityItem,
  CommodityVarietyItem,
  ProductCategory,
  ProductGradeItem,
  SaleUnit,
} from '../../../../shared/models/product.model';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { AdminAuthService } from '../../services/admin-auth.service';
import { AdminForbiddenComponent } from '../../components/forbidden/forbidden.component';

@Component({
  selector: 'app-admin-categories',
  standalone: true,
  imports: [CommonModule, FormsModule, AdminForbiddenComponent],
  templateUrl: './categories.component.html',
  styleUrl: './categories.component.scss',
})
export class AdminCategoriesComponent implements OnInit {
  readonly auth = inject(AdminAuthService);
  private readonly adminApi = inject(AdminApiService);
  private readonly toast = inject(ToastService);

  readonly canAccess = computed(() => this.auth.canAccessModule('categories'));
  readonly canEdit = computed(() => this.auth.canPerformAction('categories'));

  activeTab = signal<'categories' | 'commodities' | 'varieties' | 'grades'>('categories');
  searchQuery = signal('');
  filterCategoryId = signal('');
  filterCommodityId = signal('');
  loading = signal(false);
  saving = signal(false);
  errorMessage = signal('');

  categories = signal<ProductCategory[]>([]);
  commodities = signal<CommodityItem[]>([]);
  varieties = signal<CommodityVarietyItem[]>([]);
  grades = signal<ProductGradeItem[]>([]);

  // Modal state
  modalMode = signal<'none' | 'category' | 'commodity' | 'variety' | 'grade'>('none');
  editingId = signal<string | null>(null);
  confirmToggle = signal<{ kind: 'category' | 'commodity' | 'variety' | 'grade'; id: string; name: string; nextActive: boolean; impactCount: number } | null>(null);

  formCategory = { name: '', slug: '', description: '', displayOrder: 0, isActive: true };
  formCommodity = { categoryId: '', code: '', name: '', slug: '', description: '', defaultSaleUnit: 'KG' as SaleUnit, forecastEligible: true, excludeReason: '', displayOrder: 0, isActive: true };
  formVariety = { commodityId: '', code: '', name: '', slug: '', description: '', displayOrder: 0, isActive: true };
  formGrade = { code: '', name: '', rankOrder: 1, description: '', isActive: true };

  filteredCategories = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    return this.categories().filter((c) => !q || c.name.toLowerCase().includes(q) || c.slug.toLowerCase().includes(q));
  });

  filteredCommodities = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const catId = this.filterCategoryId();
    return this.commodities().filter(
      (c) =>
        (!catId || c.categoryId === catId) &&
        (!q || c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q) || (c.category?.name ?? '').toLowerCase().includes(q)),
    );
  });

  filteredVarieties = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const cmdId = this.filterCommodityId();
    return this.varieties().filter(
      (v) =>
        (!cmdId || v.commodityId === cmdId) &&
        (!q || v.name.toLowerCase().includes(q) || v.code.toLowerCase().includes(q) || (v.commodity?.name ?? '').toLowerCase().includes(q)),
    );
  });

  filteredGrades = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    return this.grades().filter((g) => !q || g.name.toLowerCase().includes(q) || g.code.toLowerCase().includes(q));
  });

  ngOnInit(): void {
    void this.reloadAll();
  }

  async reloadAll(): Promise<void> {
    this.loading.set(true);
    this.errorMessage.set('');
    try {
      const [cats, cmds, vars, grds] = await Promise.all([
        firstValueFrom(this.adminApi.listAdminCategories()),
        firstValueFrom(this.adminApi.listAdminCommodities()),
        firstValueFrom(this.adminApi.listAdminVarieties()),
        firstValueFrom(this.adminApi.listAdminGrades()),
      ]);
      this.categories.set(cats);
      this.commodities.set(cmds);
      this.varieties.set(vars);
      this.grades.set(grds);
    } catch (err: any) {
      this.errorMessage.set(err?.error?.error?.message || 'Không tải được cây danh mục từ máy chủ.');
    } finally {
      this.loading.set(false);
    }
  }

  toSlug(value: string): string {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/gi, 'd')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  }

  toCode(prefix: string, value: string): string {
    return `${prefix}-${this.toSlug(value).toUpperCase().replace(/-/g, '-')}`.slice(0, 60);
  }

  openCreate(): void {
    this.editingId.set(null);
    const tab = this.activeTab();
    if (tab === 'categories') {
      this.formCategory = { name: '', slug: '', description: '', displayOrder: this.categories().length + 1, isActive: true };
      this.modalMode.set('category');
    } else if (tab === 'commodities') {
      this.formCommodity = {
        categoryId: this.filterCategoryId() || this.categories()[0]?.id || '',
        code: '',
        name: '',
        slug: '',
        description: '',
        defaultSaleUnit: 'KG',
        forecastEligible: true,
        excludeReason: '',
        displayOrder: this.commodities().length + 1,
        isActive: true,
      };
      this.modalMode.set('commodity');
    } else if (tab === 'varieties') {
      this.formVariety = {
        commodityId: this.filterCommodityId() || this.commodities()[0]?.id || '',
        code: '',
        name: '',
        slug: '',
        description: '',
        displayOrder: this.varieties().length + 1,
        isActive: true,
      };
      this.modalMode.set('variety');
    } else {
      this.formGrade = { code: '', name: '', rankOrder: this.grades().length + 1, description: '', isActive: true };
      this.modalMode.set('grade');
    }
  }

  openEditCategory(cat: ProductCategory): void {
    this.editingId.set(cat.id);
    this.formCategory = {
      name: cat.name,
      slug: cat.slug,
      description: cat.description || '',
      displayOrder: cat.displayOrder ?? 0,
      isActive: cat.isActive !== false,
    };
    this.modalMode.set('category');
  }

  openEditCommodity(cmd: CommodityItem): void {
    this.editingId.set(cmd.id);
    this.formCommodity = {
      categoryId: cmd.categoryId,
      code: cmd.code,
      name: cmd.name,
      slug: cmd.slug,
      description: cmd.description || '',
      defaultSaleUnit: (cmd.defaultSaleUnit || 'KG') as SaleUnit,
      forecastEligible: cmd.forecastEligible !== false,
      excludeReason: cmd.excludeReason || '',
      displayOrder: cmd.displayOrder ?? 0,
      isActive: cmd.isActive !== false,
    };
    this.modalMode.set('commodity');
  }

  openEditVariety(v: CommodityVarietyItem): void {
    this.editingId.set(v.id);
    this.formVariety = {
      commodityId: v.commodityId,
      code: v.code,
      name: v.name,
      slug: v.slug,
      description: v.description || '',
      displayOrder: v.displayOrder ?? 0,
      isActive: v.isActive !== false,
    };
    this.modalMode.set('variety');
  }

  openEditGrade(g: ProductGradeItem): void {
    this.editingId.set(g.id);
    this.formGrade = {
      code: g.code,
      name: g.name,
      rankOrder: g.rankOrder,
      description: g.description || '',
      isActive: g.isActive !== false,
    };
    this.modalMode.set('grade');
  }

  closeModal(): void {
    this.modalMode.set('none');
    this.editingId.set(null);
  }

  async saveModal(): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    try {
      const id = this.editingId();
      const mode = this.modalMode();
      if (mode === 'category') {
        const slug = this.formCategory.slug.trim() || this.toSlug(this.formCategory.name);
        const payload = { ...this.formCategory, slug };
        if (id) await firstValueFrom(this.adminApi.updateCategory(id, payload));
        else await firstValueFrom(this.adminApi.createCategory(payload));
        this.toast.success(id ? 'Đã cập nhật danh mục' : 'Đã tạo danh mục mới');
      } else if (mode === 'commodity') {
        const slug = this.formCommodity.slug.trim() || this.toSlug(this.formCommodity.name);
        const code = this.formCommodity.code.trim() || this.toCode('CMD', this.formCommodity.name);
        const payload = { ...this.formCommodity, slug, code, excludeReason: this.formCommodity.excludeReason || null };
        if (id) await firstValueFrom(this.adminApi.updateCommodity(id, payload));
        else await firstValueFrom(this.adminApi.createCommodity(payload));
        this.toast.success(id ? 'Đã cập nhật loại nông sản' : 'Đã tạo loại nông sản mới');
      } else if (mode === 'variety') {
        const slug = this.formVariety.slug.trim() || this.toSlug(this.formVariety.name);
        const code = this.formVariety.code.trim() || this.toCode('VAR', this.formVariety.name);
        const payload = { ...this.formVariety, slug, code };
        if (id) await firstValueFrom(this.adminApi.updateVariety(id, payload));
        else await firstValueFrom(this.adminApi.createVariety(payload));
        this.toast.success(id ? 'Đã cập nhật giống nông sản' : 'Đã tạo giống nông sản mới');
      } else if (mode === 'grade') {
        const code = this.formGrade.code.trim() || this.toCode('GRD', this.formGrade.name);
        const payload = { ...this.formGrade, code };
        if (id) await firstValueFrom(this.adminApi.updateGrade(id, payload));
        else await firstValueFrom(this.adminApi.createGrade(payload));
        this.toast.success(id ? 'Đã cập nhật phẩm cấp' : 'Đã tạo phẩm cấp mới');
      }
      this.closeModal();
      await this.reloadAll();
    } catch (err: any) {
      this.toast.error(err?.error?.error?.message || 'Thao tác lưu thất bại. Vui lòng kiểm tra dữ liệu trùng lặp hoặc quyền hạn.');
    } finally {
      this.saving.set(false);
    }
  }

  requestToggle(kind: 'category' | 'commodity' | 'variety' | 'grade', id: string, name: string, currentActive: boolean, impactCount: number): void {
    const nextActive = !currentActive;
    if (!nextActive && impactCount > 0) {
      this.confirmToggle.set({ kind, id, name, nextActive, impactCount });
      return;
    }
    void this.executeToggle({ kind, id, name, nextActive, impactCount });
  }

  async executeToggle(target = this.confirmToggle()): Promise<void> {
    if (!target || this.saving()) return;
    this.saving.set(true);
    try {
      if (target.kind === 'category') await firstValueFrom(this.adminApi.updateCategory(target.id, { isActive: target.nextActive }));
      else if (target.kind === 'commodity') await firstValueFrom(this.adminApi.updateCommodity(target.id, { isActive: target.nextActive }));
      else if (target.kind === 'variety') await firstValueFrom(this.adminApi.updateVariety(target.id, { isActive: target.nextActive }));
      else await firstValueFrom(this.adminApi.updateGrade(target.id, { isActive: target.nextActive }));
      this.toast.success(target.nextActive ? `Đã kích hoạt "${target.name}"` : `Đã ngừng hoạt động "${target.name}"`);
      this.confirmToggle.set(null);
      await this.reloadAll();
    } catch (err: any) {
      this.toast.error(err?.error?.error?.message || 'Không thể thay đổi trạng thái.');
    } finally {
      this.saving.set(false);
    }
  }
}
