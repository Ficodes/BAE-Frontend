import { HttpClient } from '@angular/common/http';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from 'src/environments/environment';
import { AnalyticsComponent } from './analytics.component';

describe('AnalyticsComponent', () => {
  let component: AnalyticsComponent;
  let httpMock: HttpTestingController;
  let originalAnalytics: string;
  let originalAnalyticsEnabled: boolean;

  const dashboardsUrl = `${environment.BASE_URL}${environment.analyticsDashboardsEndpoint}`;
  const guestTokenUrl = `${environment.BASE_URL}${environment.analyticsGuestTokenEndpoint}`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule]
    });

    originalAnalytics = environment.analytics;
    originalAnalyticsEnabled = environment.analyticsEnabled;
    environment.analytics = 'https://superset.example.com';
    environment.analyticsEnabled = true;

    // No view is rendered, so the dashboards are listed but never embedded
    component = new AnalyticsComponent(TestBed.inject(HttpClient));
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    component.ngOnDestroy();
    httpMock.verify();
    environment.analytics = originalAnalytics;
    environment.analyticsEnabled = originalAnalyticsEnabled;
  });

  async function loadDashboards(response: any): Promise<void> {
    component.ngOnInit();
    const req = httpMock.expectOne(dashboardsUrl);
    expect(req.request.method).toBe('GET');
    req.flush(response);
    await waitForPendingRequests();
  }

  it('renders a tab for each dashboard returned by the proxy and selects the first one', async () => {
    await loadDashboards([
      { dashboardId: 'spend-dashboard', label: 'Spend Analysis' },
      { dashboardId: 'traffic-dashboard', label: 'Traffic Analysis' }
    ]);

    expect(component.tabs).toEqual([
      { dashboardId: 'spend-dashboard', label: 'Spend Analysis' },
      { dashboardId: 'traffic-dashboard', label: 'Traffic Analysis' }
    ]);
    expect(component.selectedDashboardId).toBe('spend-dashboard');
    expect(component.getTabClass('spend-dashboard')).toContain('bg-[#1f4fbf]');
    expect(component.getTabClass('traffic-dashboard')).not.toContain('bg-[#1f4fbf]');
  });

  it('ignores malformed dashboards', async () => {
    await loadDashboards([
      { dashboardId: '', label: 'Empty' },
      { label: 'No id' },
      'dashboard',
      { dashboardId: 'spend-dashboard', label: 'Spend Analysis' }
    ]);

    expect(component.tabs).toEqual([{ dashboardId: 'spend-dashboard', label: 'Spend Analysis' }]);
  });

  it('shows a message when no dashboard is available for the user', async () => {
    await loadDashboards([]);

    expect(component.tabs).toEqual([]);
    expect(component.loading).toBeFalse();
    expect(component.statusMessage).toBe('No dashboards are available for your account.');
  });

  it('shows an error when the dashboards cannot be listed', async () => {
    spyOn(console, 'error');
    component.ngOnInit();
    httpMock.expectOne(dashboardsUrl).flush({ error: 'Analytics is disabled' }, { status: 403, statusText: 'Forbidden' });
    await waitForPendingRequests();

    expect(component.tabs).toEqual([]);
    expect(component.loading).toBeFalse();
    expect(component.errorMessage).toBe('Unable to load the available dashboards.');
  });

  it('does not request the dashboards when analytics is disabled', () => {
    environment.analyticsEnabled = false;

    component.ngOnInit();

    httpMock.expectNone(dashboardsUrl);
    expect(component.hasDashboardConfig).toBeFalse();
  });

  it('only selects dashboards that are listed', async () => {
    await loadDashboards([{ dashboardId: 'spend-dashboard', label: 'Spend Analysis' }]);

    component.selectTab('financial-dashboard');

    expect(component.selectedDashboardId).toBe('spend-dashboard');
  });

  it('requests the guest token for the selected dashboard', async () => {
    const promise = (component as any).fetchGuestToken('traffic-dashboard');

    const req = httpMock.expectOne(guestTokenUrl);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ dashboardId: 'traffic-dashboard' });
    req.flush({ dashboardId: 'traffic-dashboard', token: 'guest-token' });

    expect(await promise).toEqual({ dashboardId: 'traffic-dashboard', token: 'guest-token' });
  });
});

function waitForPendingRequests(): Promise<void> {
  return new Promise(resolve => setTimeout(resolve));
}
