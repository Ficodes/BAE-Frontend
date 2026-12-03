import { HttpClient } from '@angular/common/http';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AnalyticsConfigComponent } from './analytics-config.component';
import { environment } from 'src/environments/environment';

describe('AnalyticsConfigComponent', () => {
  let component: AnalyticsConfigComponent;
  let httpMock: HttpTestingController;

  const analyticsConfig = {
    analytics: 'https://superset.example.com',
    analyticsEnabled: true,
    analyticsDashboards: [
      { label: 'Spend Analysis', dashboardId: 'spend-dashboard', roles: ['all'] },
      { label: 'Traffic Analysis', dashboardId: 'traffic-dashboard', roles: ['seller'] },
      { label: 'Financial Analysis', dashboardId: 'financial-dashboard', roles: ['orgAdmin', 'admin'] }
    ],
    analyticsSuperset: {
      guestTokenPath: '/api/v1/dome/guest_token/'
    }
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule]
    });

    component = new AnalyticsConfigComponent(TestBed.inject(HttpClient));
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  async function loadInitialConfig(): Promise<void> {
    const promise = component.loadConfig();
    httpMock.expectOne(`${environment.BASE_URL}/config/analytics`).flush(analyticsConfig);
    await promise;
  }

  it('renders GET /config/analytics using the new guest token config shape', async () => {
    const promise = component.loadConfig();

    const req = httpMock.expectOne(`${environment.BASE_URL}/config/analytics`);
    expect(req.request.method).toBe('GET');
    req.flush(analyticsConfig);

    await promise;

    expect(component.analyticsForm.controls.analytics.value).toBe(analyticsConfig.analytics);
    expect(component.analyticsForm.controls.analyticsEnabled.value).toBeTrue();
    expect(component.dashboardsArray.getRawValue()).toEqual([
      { label: 'Spend Analysis', dashboardId: 'spend-dashboard', roles: { all: true, seller: false, orgAdmin: false, admin: false } },
      { label: 'Traffic Analysis', dashboardId: 'traffic-dashboard', roles: { all: false, seller: true, orgAdmin: false, admin: false } },
      { label: 'Financial Analysis', dashboardId: 'financial-dashboard', roles: { all: false, seller: false, orgAdmin: true, admin: true } }
    ]);
    expect(JSON.parse(component.providedJson)).toEqual(analyticsConfig);
  });

  it('sends exactly the new analytics config shape when saving the form', async () => {
    await loadInitialConfig();

    const promise = component.saveConfig();

    const patchReq = httpMock.expectOne(`${environment.BASE_URL}/config/analytics`);
    expect(patchReq.request.method).toBe('PATCH');
    expect(patchReq.request.body).toEqual(analyticsConfig);
    expect(patchReq.request.body.analyticsSuperset).toEqual({
      guestTokenPath: '/api/v1/dome/guest_token/'
    });
    patchReq.flush(analyticsConfig);
    await waitForPendingRequests();

    const getReq = httpMock.expectOne(`${environment.BASE_URL}/config/analytics`);
    expect(getReq.request.method).toBe('GET');
    getReq.flush(analyticsConfig);

    await promise;
  });

  it('disables the specific roles while All users is selected', async () => {
    await loadInitialConfig();
    const roles = component.dashboardsArray.at(0).controls.roles.controls;

    expect(roles.seller.disabled).toBeTrue();
    expect(roles.orgAdmin.disabled).toBeTrue();
    expect(roles.admin.disabled).toBeTrue();

    roles.all.setValue(false);
    expect(roles.seller.enabled).toBeTrue();

    roles.seller.setValue(true);
    roles.all.setValue(true);
    expect(roles.seller.value).toBeFalse();
    expect(roles.seller.disabled).toBeTrue();
  });

  it('adds, moves and removes dashboards keeping the order in the payload', async () => {
    await loadInitialConfig();

    component.moveDashboard(2, -1);
    component.moveDashboard(0, -1);
    component.addDashboard();
    const added = component.dashboardsArray.at(3);
    added.controls.label.setValue('Usage Monitor');
    added.controls.dashboardId.setValue('usage-dashboard');
    added.controls.roles.controls.admin.setValue(true);
    component.removeDashboard(0);

    const promise = component.saveConfig();

    const patchReq = httpMock.expectOne(`${environment.BASE_URL}/config/analytics`);
    expect(patchReq.request.body.analyticsDashboards).toEqual([
      { label: 'Financial Analysis', dashboardId: 'financial-dashboard', roles: ['orgAdmin', 'admin'] },
      { label: 'Traffic Analysis', dashboardId: 'traffic-dashboard', roles: ['seller'] },
      { label: 'Usage Monitor', dashboardId: 'usage-dashboard', roles: ['admin'] }
    ]);
    patchReq.flush(analyticsConfig);
    await waitForPendingRequests();

    httpMock.expectOne(`${environment.BASE_URL}/config/analytics`).flush(analyticsConfig);
    await promise;
  });

  [
    {
      description: 'a dashboard without roles',
      change: () => component.dashboardsArray.at(1).controls.roles.controls.seller.setValue(false),
      message: 'Dashboard 2: select at least one role.'
    },
    {
      description: 'a duplicated dashboard ID',
      change: () => component.dashboardsArray.at(2).controls.dashboardId.setValue('traffic-dashboard'),
      message: 'Dashboard 3: dashboard ID traffic-dashboard is duplicated.'
    },
    {
      description: 'a dashboard without label',
      change: () => component.dashboardsArray.at(0).controls.label.setValue(' '),
      message: 'Dashboard 1: label is required.'
    }
  ].forEach(({ description, change, message }) => {
    it(`does not save ${description}`, async () => {
      await loadInitialConfig();
      change();

      await component.saveConfig();

      httpMock.expectNone(`${environment.BASE_URL}/config/analytics`);
      expect(component.errorMessage).toBe(message);
      expect(component.showError).toBeTrue();
    });
  });

  it('does not save provided JSON using the previous dashboards object', async () => {
    component.providedJson = JSON.stringify({
      ...analyticsConfig,
      analyticsDashboards: { businessInsightsNonLear: 'traffic-dashboard' }
    });

    await component.saveProvidedJson();

    httpMock.expectNone(`${environment.BASE_URL}/config/analytics`);
    expect(component.errorMessage).toBe('analyticsDashboards must be a list.');
  });

  it('drops obsolete Superset auth and RLS fields when saving provided JSON', async () => {
    component.providedJson = JSON.stringify({
      ...analyticsConfig,
      analyticsSuperset: {
        ...analyticsConfig.analyticsSuperset,
        username: 'admin',
        password: 'secret',
        provider: 'db',
        passwordConfigured: true,
        rls: {
          businessInsightsNonLear: [
            {
              datasets: [1],
              clauseTemplate: 'party_id = {{ partyId }}'
            }
          ]
        }
      }
    });

    const promise = component.saveProvidedJson();

    const patchReq = httpMock.expectOne(`${environment.BASE_URL}/config/analytics`);
    expect(patchReq.request.method).toBe('PATCH');
    expect(patchReq.request.body).toEqual(analyticsConfig);
    patchReq.flush(analyticsConfig);
    await waitForPendingRequests();

    const getReq = httpMock.expectOne(`${environment.BASE_URL}/config/analytics`);
    expect(getReq.request.method).toBe('GET');
    getReq.flush(analyticsConfig);

    await promise;
  });
});

function waitForPendingRequests(): Promise<void> {
  return new Promise(resolve => setTimeout(resolve));
}
