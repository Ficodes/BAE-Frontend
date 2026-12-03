import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { embedDashboard, type EmbeddedDashboard } from '@superset-ui/embedded-sdk';
import { firstValueFrom } from 'rxjs';
import { environment } from 'src/environments/environment';

// Dashboard the current user can access, as returned by the proxy
export interface AnalyticsDashboardTab {
  dashboardId: string;
  label: string;
}

const DASHBOARD_ICON_PATH = 'M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 0 1 3 19.875v-6.75ZM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V8.625ZM16.5 4.125C16.5 3.504 17.004 3 17.625 3h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V4.125Z';

@Component({
  selector: 'app-analytics',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './analytics.component.html',
  styleUrl: './analytics.component.css'
})
export class AnalyticsComponent implements OnInit, OnDestroy {
  @ViewChild('supersetMount') supersetMount?: ElementRef<HTMLElement>;

  readonly dashboardIconPath = DASHBOARD_ICON_PATH;

  tabs: AnalyticsDashboardTab[] = [];
  selectedDashboardId = '';
  loading = false;
  errorMessage = '';
  statusMessage = '';

  private embeddedDashboard: EmbeddedDashboard | null = null;
  private embedSequence = 0;

  constructor(private http: HttpClient) {}

  // The mount point is only used once the dashboards list has been received,
  // when the view has already been initialized
  ngOnInit(): void {
    void this.loadDashboards();
  }

  ngOnDestroy(): void {
    this.embedSequence++;
    this.unmountDashboard();
  }

  selectTab(dashboardId: string): void {
    if (this.selectedDashboardId === dashboardId || !this.tabs.some(tab => tab.dashboardId === dashboardId)) {
      return;
    }

    this.selectedDashboardId = dashboardId;
    void this.embedSelectedDashboard();
  }

  get supersetDomain(): string {
    return environment.analytics ?? '';
  }

  get analyticsEnabled(): boolean {
    return environment.analyticsEnabled;
  }

  get hasDashboardConfig(): boolean {
    return this.analyticsEnabled && Boolean(this.supersetDomain);
  }

  getTabClass(dashboardId: string): string {
    return this.selectedDashboardId === dashboardId
      ? 'bg-[#1f4fbf] text-white shadow-sm'
      : 'bg-transparent text-[#526179] hover:bg-[#EBF0F7] hover:text-[#1f4fbf]';
  }

  private async loadDashboards(): Promise<void> {
    if (!this.hasDashboardConfig) {
      return;
    }

    const sequence = ++this.embedSequence;
    this.loading = true;
    this.errorMessage = '';
    this.statusMessage = 'Loading dashboards...';

    try {
      const endpoint = this.resolveBackendUrl(environment.analyticsDashboardsEndpoint);
      const response = await firstValueFrom(this.http.get<any>(endpoint));

      if (sequence !== this.embedSequence) {
        return;
      }

      this.tabs = this.readTabs(response);
    } catch (error) {
      console.error('Failed to load analytics dashboards', error);
      if (sequence === this.embedSequence) {
        this.loading = false;
        this.statusMessage = '';
        this.errorMessage = 'Unable to load the available dashboards.';
      }
      return;
    }

    if (this.tabs.length === 0) {
      this.loading = false;
      this.statusMessage = 'No dashboards are available for your account.';
      return;
    }

    this.selectedDashboardId = this.tabs[0].dashboardId;
    await this.embedSelectedDashboard();
  }

  private readTabs(response: any): AnalyticsDashboardTab[] {
    if (!Array.isArray(response)) {
      return [];
    }

    return response
      .filter(entry => typeof entry?.dashboardId === 'string' && entry.dashboardId && typeof entry?.label === 'string')
      .map(entry => ({ dashboardId: entry.dashboardId, label: entry.label }));
  }

  private async embedSelectedDashboard(): Promise<void> {
    const sequence = ++this.embedSequence;
    const mountPoint = this.supersetMount?.nativeElement;

    this.unmountDashboard();
    this.errorMessage = '';

    if (!mountPoint) {
      this.loading = false;
      return;
    }

    mountPoint.innerHTML = '';

    if (!this.analyticsEnabled) {
      this.loading = false;
      this.statusMessage = 'Analytics is disabled.';
      return;
    }

    if (!this.supersetDomain) {
      this.loading = false;
      this.statusMessage = 'Dashboard configuration is missing.';
      return;
    }

    this.loading = true;
    this.statusMessage = 'Loading dashboard...';

    try {
      const guestToken = await this.fetchGuestToken(this.selectedDashboardId);

      if (sequence !== this.embedSequence) {
        return;
      }

      const embeddedDashboard = await embedDashboard({
        id: guestToken.dashboardId,
        supersetDomain: this.supersetDomain,
        mountPoint,
        fetchGuestToken: () => Promise.resolve(guestToken.token),
        dashboardUiConfig: {
          hideTitle: false,
          hideTab: false,
          hideChartControls: true,
          filters: {
            expanded: true,
            visible: true
          },
          urlParams: {}
        },
        iframeSandboxExtras: [
          'allow-top-navigation',
          'allow-popups-to-escape-sandbox'
        ],
        referrerPolicy: '*' as ReferrerPolicy
      });

      if (sequence !== this.embedSequence) {
        embeddedDashboard.unmount();
        return;
      }

      this.embeddedDashboard = embeddedDashboard;
      this.statusMessage = '';
    } catch (error) {
      console.error('Failed to embed Superset dashboard', error);
      if (sequence === this.embedSequence) {
        this.errorMessage = 'Unable to load dashboard.';
        this.statusMessage = '';
      }
    } finally {
      if (sequence === this.embedSequence) {
        this.loading = false;
      }
    }
  }

  private async fetchGuestToken(selectedDashboardId: string): Promise<{ dashboardId: string; token: string }> {
    const endpoint = this.resolveBackendUrl(environment.analyticsGuestTokenEndpoint);
    const response = await firstValueFrom(this.http.post<any>(endpoint, { dashboardId: selectedDashboardId }));
    const dashboardId = response?.dashboardId ?? response?.dashboard_id ?? response?.id ?? '';
    const token = this.extractGuestToken(response);

    if (!dashboardId) {
      throw new Error('Guest token endpoint did not return a dashboard id.');
    }
    if (!token) {
      throw new Error('Guest token endpoint did not return a token.');
    }

    return { dashboardId, token };
  }

  private extractGuestToken(response: any): string {
    if (typeof response === 'string') {
      return response;
    }

    return response?.token
      ?? response?.guestToken
      ?? response?.guest_token
      ?? '';
  }

  private resolveBackendUrl(endpoint: string): string {
    if (/^https?:\/\//i.test(endpoint)) {
      return endpoint;
    }

    const normalizedEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    return `${environment.BASE_URL}${normalizedEndpoint}`;
  }

  private unmountDashboard(): void {
    this.embeddedDashboard?.unmount();
    this.embeddedDashboard = null;
  }
}
