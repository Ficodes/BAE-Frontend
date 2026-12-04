import { HttpClient } from '@angular/common/http';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormArray, FormControl, FormGroup, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { environment } from 'src/environments/environment';

// Role keys understood by the proxy. Except for 'all', each key is resolved
// to the deployment role name (config.roles) by the proxy.
export type AnalyticsDashboardRole = 'all' | 'seller' | 'orgAdmin' | 'admin';
const ROLE_ALL: AnalyticsDashboardRole = 'all';
const SPECIFIC_ROLES: AnalyticsDashboardRole[] = ['seller', 'orgAdmin', 'admin'];
const DEFAULT_GUEST_TOKEN_PATH = '/api/v1/dome/guest_token/';

export interface AnalyticsDashboard {
  label: string;
  dashboardId: string;
  roles: AnalyticsDashboardRole[];
}

interface AnalyticsConfigPayload {
  analytics: string;
  analyticsEnabled: boolean;
  analyticsDashboards: AnalyticsDashboard[];
  analyticsSuperset: {
    guestTokenPath: string;
  };
}

type DashboardRolesGroup = FormGroup<Record<AnalyticsDashboardRole, FormControl<boolean>>>;
type DashboardGroup = FormGroup<{
  label: FormControl<string>;
  dashboardId: FormControl<string>;
  roles: DashboardRolesGroup;
}>;

@Component({
  selector: 'analytics-config',
  templateUrl: './analytics-config.component.html',
  styleUrl: './analytics-config.component.css'
})
export class AnalyticsConfigComponent implements OnInit, OnDestroy {
  readonly roleOptions: Array<{ key: AnalyticsDashboardRole; label: string }> = [
    { key: 'all', label: 'All users' },
    { key: 'seller', label: 'Seller' },
    { key: 'orgAdmin', label: 'Org Admin (LEAR)' },
    { key: 'admin', label: 'Admin' }
  ];

  loading = false;
  saving = false;
  showError = false;
  showSuccess = false;
  errorMessage = '';
  successMessage = '';
  providedJson = '';
  private successTimeoutId: ReturnType<typeof setTimeout> | null = null;

  analyticsForm = new FormGroup({
    analyticsEnabled: new FormControl<boolean>(false, { nonNullable: true }),
    analytics: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required]
    }),
    analyticsDashboards: new FormArray<DashboardGroup>([]),
    analyticsSuperset: new FormGroup({
      guestTokenPath: new FormControl<string>(DEFAULT_GUEST_TOKEN_PATH, {
        nonNullable: true,
        validators: [Validators.required]
      })
    })
  });

  constructor(private http: HttpClient) {}

  ngOnInit(): void {
    void this.loadConfig();
  }

  ngOnDestroy(): void {
    if (this.successTimeoutId) {
      clearTimeout(this.successTimeoutId);
      this.successTimeoutId = null;
    }
  }

  async loadConfig(): Promise<void> {
    this.loading = true;
    this.showError = false;

    try {
      await this.syncFromBackend();
    } catch (error: any) {
      this.handleError(error, 'There was an error while loading analytics configuration.');
    } finally {
      this.loading = false;
    }
  }

  async saveConfig(): Promise<void> {
    if (this.saving) {
      return;
    }

    this.showError = false;
    this.showSuccess = false;
    this.saving = true;

    try {
      const payload = this.buildPayload();
      await this.saveAnalyticsPayload(payload);
      await this.syncFromBackend();

      this.successMessage = 'Analytics configuration saved successfully.';
      this.showSuccess = true;
      this.successTimeoutId = setTimeout(() => {
        this.showSuccess = false;
      }, 3000);
    } catch (error: any) {
      this.handleError(error, 'There was an error while saving analytics configuration.');
    } finally {
      this.saving = false;
    }
  }

  async saveProvidedJson(): Promise<void> {
    if (this.saving) {
      return;
    }

    this.showError = false;
    this.showSuccess = false;
    this.saving = true;

    try {
      const parsed = this.parseProvidedJson(this.providedJson);
      const payload = this.normalizeProvidedAnalyticsForSave(parsed);
      await this.saveAnalyticsPayload(payload);
      await this.syncFromBackend();

      this.successMessage = 'Analytics JSON saved successfully.';
      this.showSuccess = true;
      this.successTimeoutId = setTimeout(() => {
        this.showSuccess = false;
      }, 3000);
    } catch (error: any) {
      this.handleError(error, 'There was an error while saving provided JSON.');
    } finally {
      this.saving = false;
    }
  }

  loadProvidedJsonIntoForm(): void {
    try {
      const parsed = this.parseProvidedJson(this.providedJson);
      const normalized = this.normalizeProvidedAnalyticsForSave(parsed);
      this.loadAnalyticsConfig(normalized);
      this.providedJson = JSON.stringify(this.normalizeAnalyticsForJson(normalized), null, 2);
    } catch (error: any) {
      this.handleError(error, 'The provided JSON could not be loaded into the form.');
    }
  }

  get dashboardsArray(): FormArray<DashboardGroup> {
    return this.analyticsForm.controls.analyticsDashboards;
  }

  addDashboard(): void {
    this.dashboardsArray.push(this.createDashboardGroup({ label: '', dashboardId: '', roles: [] }));
  }

  removeDashboard(index: number): void {
    this.dashboardsArray.removeAt(index);
  }

  moveDashboard(index: number, offset: number): void {
    const target = index + offset;
    if (target < 0 || target >= this.dashboardsArray.length) {
      return;
    }

    const group = this.dashboardsArray.at(index);
    this.dashboardsArray.removeAt(index);
    this.dashboardsArray.insert(target, group);
  }

  private createDashboardGroup(dashboard: AnalyticsDashboard): DashboardGroup {
    const roles = new FormGroup({
      all: new FormControl<boolean>(dashboard.roles.includes(ROLE_ALL), { nonNullable: true }),
      seller: new FormControl<boolean>(dashboard.roles.includes('seller'), { nonNullable: true }),
      orgAdmin: new FormControl<boolean>(dashboard.roles.includes('orgAdmin'), { nonNullable: true }),
      admin: new FormControl<boolean>(dashboard.roles.includes('admin'), { nonNullable: true })
    });

    // 'All users' already includes every role, so the others are disabled
    const syncSpecificRoles = (all: boolean) => {
      SPECIFIC_ROLES.forEach(role => {
        const control = roles.controls[role];
        if (all) {
          control.setValue(false, { emitEvent: false });
          control.disable({ emitEvent: false });
        } else {
          control.enable({ emitEvent: false });
        }
      });
    };
    syncSpecificRoles(roles.controls.all.value);
    roles.controls.all.valueChanges.subscribe(syncSpecificRoles);

    return new FormGroup({
      label: new FormControl<string>(dashboard.label, { nonNullable: true, validators: [Validators.required] }),
      dashboardId: new FormControl<string>(dashboard.dashboardId, { nonNullable: true, validators: [Validators.required] }),
      roles
    });
  }

  private async syncFromBackend(): Promise<void> {
    const config = await firstValueFrom(this.http.get<any>(`${environment.BASE_URL}/config/analytics`));
    this.loadAnalyticsConfig(config);
    this.providedJson = JSON.stringify(this.normalizeAnalyticsForJson(config), null, 2);
  }

  private async saveAnalyticsPayload(payload: AnalyticsConfigPayload): Promise<void> {
    const response = await firstValueFrom(this.http.patch<any>(`${environment.BASE_URL}/config/analytics`, payload));

    environment.analytics = response?.analytics ?? payload.analytics;
    environment.analyticsEnabled = response?.analyticsEnabled ?? payload.analyticsEnabled;
  }

  private loadAnalyticsConfig(config: any): void {
    this.analyticsForm.patchValue({
      analyticsEnabled: typeof config?.analyticsEnabled === 'boolean'
        ? config.analyticsEnabled
        : false,
      analytics: this.readAnalyticsUrl(config),
      analyticsSuperset: {
        guestTokenPath: this.readGuestTokenPath(config)
      }
    });

    this.dashboardsArray.clear();
    this.readDashboards(config?.analyticsDashboards)
      .forEach(dashboard => this.dashboardsArray.push(this.createDashboardGroup(dashboard)));
  }

  private buildPayload(): AnalyticsConfigPayload {
    const superset = this.analyticsForm.get('analyticsSuperset') as FormGroup;

    const payload: AnalyticsConfigPayload = {
      analytics: this.requireString(this.analyticsForm.get('analytics')?.value, 'Analytics URL is required.'),
      analyticsEnabled: this.requireBoolean(this.analyticsForm.get('analyticsEnabled')?.value, 'Analytics enabled must be a boolean.'),
      analyticsDashboards: this.requireDashboards(this.dashboardsArray.controls.map(group => {
        const raw = group.getRawValue();
        return {
          label: raw.label,
          dashboardId: raw.dashboardId,
          roles: this.roleOptions.map(option => option.key).filter(role => raw.roles[role])
        };
      })),
      analyticsSuperset: {
        guestTokenPath: this.requireString(superset.get('guestTokenPath')?.value, 'Guest token path is required.')
      }
    };

    return payload;
  }

  private normalizeProvidedAnalyticsForSave(parsed: any): AnalyticsConfigPayload {
    const superset = parsed?.analyticsSuperset && typeof parsed.analyticsSuperset === 'object'
      ? parsed.analyticsSuperset
      : {};

    const payload: AnalyticsConfigPayload = {
      analytics: this.requireString(this.readAnalyticsUrl(parsed), 'Analytics URL is required.'),
      analyticsEnabled: this.requireBoolean(parsed?.analyticsEnabled, 'Analytics enabled must be a boolean.'),
      analyticsDashboards: this.requireDashboards(parsed?.analyticsDashboards),
      analyticsSuperset: {
        guestTokenPath: this.requireString(superset.guestTokenPath, 'Guest token path is required.')
      }
    };

    return payload;
  }

  private normalizeAnalyticsForJson(config: any): any {
    const analyticsSuperset = config?.analyticsSuperset && typeof config.analyticsSuperset === 'object'
      ? config.analyticsSuperset
      : {};
    const normalized = {
      analyticsEnabled: config?.analyticsEnabled === true,
      analytics: this.readAnalyticsUrl(config),
      analyticsDashboards: this.readDashboards(config?.analyticsDashboards),
      analyticsSuperset: {
        guestTokenPath: this.readString(analyticsSuperset.guestTokenPath) || DEFAULT_GUEST_TOKEN_PATH
      }
    };

    return normalized;
  }

  private parseProvidedJson(raw: string): any {
    const text = raw.trim();
    if (!text) {
      throw new Error('Please provide a JSON value.');
    }

    try {
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Provided JSON must be an object.');
      }
      return parsed;
    } catch {
      throw new Error('Provided JSON is invalid.');
    }
  }

  private requireString(value: any, message: string): string {
    const normalized = typeof value === 'string' ? value.trim() : '';
    if (!normalized) {
      throw new Error(message);
    }

    return normalized;
  }

  private requireBoolean(value: any, message: string): boolean {
    if (typeof value !== 'boolean') {
      throw new Error(message);
    }

    return value;
  }

  // Validates the dashboards list with the same rules the proxy applies
  private requireDashboards(value: any): AnalyticsDashboard[] {
    if (!Array.isArray(value)) {
      throw new Error('analyticsDashboards must be a list.');
    }

    const seenIds = new Set<string>();
    return value.map((entry: any, index: number) => {
      const position = `Dashboard ${index + 1}`;
      const label = this.requireString(entry?.label, `${position}: label is required.`);
      const dashboardId = this.requireString(entry?.dashboardId, `${position}: dashboard ID is required.`);

      if (seenIds.has(dashboardId)) {
        throw new Error(`${position}: dashboard ID ${dashboardId} is duplicated.`);
      }
      seenIds.add(dashboardId);

      if (!Array.isArray(entry?.roles) || entry.roles.length === 0) {
        throw new Error(`${position}: select at least one role.`);
      }

      const unknownRole = entry.roles.find((role: any) => !this.isDashboardRole(role));
      if (unknownRole !== undefined) {
        throw new Error(`${position}: unknown role ${unknownRole}.`);
      }

      return { label, dashboardId, roles: this.normalizeRoles(entry.roles) };
    });
  }

  private readDashboards(value: any): AnalyticsDashboard[] {
    if (!Array.isArray(value)) {
      return [];
    }

    return value
      .filter((entry: any) => entry && typeof entry === 'object')
      .map((entry: any) => ({
        label: this.readString(entry.label),
        dashboardId: this.readString(entry.dashboardId),
        roles: this.normalizeRoles(Array.isArray(entry.roles) ? entry.roles.filter((role: any) => this.isDashboardRole(role)) : [])
      }));
  }

  private normalizeRoles(roles: AnalyticsDashboardRole[]): AnalyticsDashboardRole[] {
    if (roles.includes(ROLE_ALL)) {
      return [ROLE_ALL];
    }

    return SPECIFIC_ROLES.filter(role => roles.includes(role));
  }

  private isDashboardRole(role: any): role is AnalyticsDashboardRole {
    return role === ROLE_ALL || SPECIFIC_ROLES.includes(role);
  }

  private readString(value: any): string {
    return typeof value === 'string' ? value : '';
  }

  private readAnalyticsUrl(config: any): string {
    if (typeof config?.analytics === 'string') {
      return config.analytics.trim();
    }

    if (config?.analytics && typeof config.analytics === 'object') {
      return this.readString(config.analytics.link)
        || this.readString(config.analytics.url)
        || this.readString(config.analytics.domain);
    }

    return '';
  }

  private readGuestTokenPath(config: any): string {
    const analyticsSuperset = config?.analyticsSuperset && typeof config.analyticsSuperset === 'object'
      ? config.analyticsSuperset
      : {};

    return this.readString(analyticsSuperset.guestTokenPath) || DEFAULT_GUEST_TOKEN_PATH;
  }

  private handleError(error: any, fallbackMessage: string): void {
    if (error?.error?.error) {
      const details = error.error.details
        ? ` ${typeof error.error.details === 'string' ? error.error.details : JSON.stringify(error.error.details)}`
        : '';
      this.errorMessage = `Error: ${error.error.error}${details}`;
    } else if (error?.message) {
      this.errorMessage = error.message;
    } else {
      this.errorMessage = fallbackMessage;
    }

    this.showError = true;
    setTimeout(() => {
      this.showError = false;
    }, 3000);
  }
}
