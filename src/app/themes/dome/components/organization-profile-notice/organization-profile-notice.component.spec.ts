import { HTTP_INTERCEPTORS } from '@angular/common/http';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { TranslateModule } from '@ngx-translate/core';
import { RequestInterceptor } from 'src/app/interceptors/requests-interceptor';
import { LoginInfo } from 'src/app/models/interfaces';
import { AccountServiceService } from 'src/app/services/account-service.service';
import { EventMessageService } from 'src/app/services/event-message.service';
import { LocalStorageService } from 'src/app/services/local-storage.service';
import { environment } from 'src/environments/environment';
import { OrganizationProfileNoticeComponent } from './organization-profile-notice.component';

describe('OrganizationProfileNoticeComponent', () => {
  let fixture: ComponentFixture<OrganizationProfileNoticeComponent>;
  let component: OrganizationProfileNoticeComponent;
  let organizationCheck: jasmine.Spy;
  let http: HttpTestingController;
  let events: EventMessageService;
  let session: LoginInfo;
  const organizationUrl = `${AccountServiceService.BASE_URL}/party/organization/party-second`;
  const firstOrganizationUrl = `${AccountServiceService.BASE_URL}/party/organization/party-first`;
  const paymentInfoUrl = `${environment.BASE_URL}/paymentInfo`;
  const completeProfile = {
    partyCharacteristic: [{ name: 'country', value: 'ES' }],
    contactMedium: [{ mediumType: 'Email', characteristic: { emailAddress: 'contact@example.com' } }]
  };

  beforeEach(async () => {
    session = {
      id: 'person', user: 'Person', username: 'Person', email: 'person@example.com',
      token: 'test-token', expire: Math.floor(Date.now() / 1000) + 3600,
      partyId: 'party-person', roles: [{ name: 'admin' }], logged_as: 'second',
      organizations: [
        { id: 'first', name: 'First organization', partyId: 'party-first', roles: [{ name: environment.ORG_ADMIN_ROLE }] },
        { id: 'second', name: 'Second organization', partyId: 'party-second', roles: [{ name: environment.ORG_ADMIN_ROLE }] }
      ]
    };
    await TestBed.configureTestingModule({
      imports: [OrganizationProfileNoticeComponent, HttpClientTestingModule, RouterTestingModule, TranslateModule.forRoot()],
      providers: [
        { provide: LocalStorageService, useValue: { getObject: () => session } },
        { provide: HTTP_INTERCEPTORS, useClass: RequestInterceptor, multi: true }
      ]
    }).compileComponents();
    fixture = TestBed.createComponent(OrganizationProfileNoticeComponent);
    component = fixture.componentInstance;
    organizationCheck = spyOn(component, 'checkOrganization').and.callThrough();
    http = TestBed.inject(HttpTestingController);
    events = TestBed.inject(EventMessageService);
  });

  afterEach(() => {
    fixture.destroy();
    http.verify();
  });

  async function open(profile: object = {}, gatewaysCount: number | string = 1): Promise<void> {
    fixture.detectChanges();
    const request = http.expectOne(organizationUrl);
    expect(request.request.method).toBe('GET');
    expect(request.request.headers.get('X-Organization')).toBe('second');
    request.flush(profile);
    const payment = http.expectOne(paymentInfoUrl);
    expect(payment.request.method).toBe('GET');
    expect(payment.request.headers.get('X-Organization')).toBe('second');
    payment.flush({ gatewaysCount });
    await organizationCheck.calls.first().returnValue;
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('checks the selected organization by partyId rather than the first organization or the person', async () => {
    await open();
    expect(component.organizationName).toBe('Second organization');
    expect(component.canEdit).toBeTrue();
    expect(component.isOpen).toBeTrue();
    expect(component.missingCountry).toBeTrue();
    expect(component.missingEmail).toBeTrue();
    expect(component.missingPaymentInfo).toBeFalse();
    const items = Array.from(fixture.nativeElement.querySelectorAll('li'), (item: HTMLLIElement) => item.textContent?.trim());
    expect(items).toEqual(['PROFILE._country', 'ORGANIZATION_PROFILE_NOTICE._contact_email']);
    expect(fixture.nativeElement.querySelector('input, select, form')).toBeNull();
  });

  it('lists all missing items and opens the organization profile with one action', async () => {
    await open({}, 0);
    const dialog = fixture.nativeElement.querySelector('[role="dialog"]');
    expect(dialog.querySelectorAll('li').length).toBe(3);
    expect(dialog.querySelectorAll('a').length).toBe(1);
    const router = TestBed.inject(Router);
    router.resetConfig([{ path: 'profile', children: [] }]);
    dialog.querySelector('[data-cy="organizationNoticeProfile"]').click();
    await fixture.whenStable();
    expect(router.url).toBe('/profile');
    expect(component.isOpen).toBeFalse();
    http.expectNone(request => request.method === 'PATCH');
  });

  for (const mediumType of ['Email', 'email', 'EMAIL']) {
    it(`does not open the notice for a complete profile with mediumType ${mediumType}`, async () => {
      await open({ ...completeProfile, contactMedium: [{ mediumType, characteristic: { emailAddress: 'contact@example.com' } }] });
      expect(component.isOpen).toBeFalse();
    });
  }

  for (const gatewaysCount of [0, '0']) {
    it(`opens for missing payment info alone when gatewaysCount is ${JSON.stringify(gatewaysCount)}`, async () => {
      await open(completeProfile, gatewaysCount);
      expect(component.isOpen).toBeTrue();
      expect(component.missingCountry).toBeFalse();
      expect(component.missingEmail).toBeFalse();
      expect(component.missingPaymentInfo).toBeTrue();
      const items = fixture.nativeElement.querySelectorAll('li');
      expect(items.length).toBe(1);
      expect(items[0].textContent).toContain('ORGANIZATION_PROFILE_NOTICE._payment_info');
      expect(fixture.nativeElement.querySelector('a').getAttribute('href')).toBe('/profile');
    });
  }

  it('shows a reminder without a form or write permission to a member, even when the person is a global admin', async () => {
    session.organizations[1].roles = [{ name: environment.SELLER_ROLE }];
    await open();
    expect(component.canEdit).toBeFalse();
    expect(component.isOpen).toBeTrue();
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('ORGANIZATION_PROFILE_NOTICE._member_message');
    expect(fixture.nativeElement.querySelector('a')).toBeNull();
    http.expectNone(request => request.method === 'PATCH');
  });

  it('does not warn members whose organization already has both attributes', async () => {
    session.organizations[1].roles = [{ name: environment.SELLER_ROLE }];
    await open(completeProfile);
    expect(component.isOpen).toBeFalse();
  });

  it('warns a member when only payment info is missing without showing the admin dashboard button', async () => {
    session.organizations[1].roles = [{ name: environment.SELLER_ROLE }];
    await open(completeProfile, 0);
    expect(component.isOpen).toBeTrue();
    expect(component.canEdit).toBeFalse();
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
    expect(fixture.nativeElement.querySelector('li').textContent).toContain('ORGANIZATION_PROFILE_NOTICE._payment_info');
    expect(fixture.nativeElement.querySelector('a')).toBeNull();
  });

  it('does not query an organization in an individual session', () => {
    session.logged_as = session.id;
    fixture.detectChanges();
    http.expectNone(organizationUrl);
    expect(component.isOpen).toBeFalse();
  });

  it('does not query an organization with an expired or missing session', async () => {
    session.expire = 0;
    fixture.detectChanges();
    http.expectNone(organizationUrl);
    session = {} as LoginInfo;
    events.emitLogin(session);
    await fixture.whenStable();
    expect(component.isOpen).toBeFalse();
  });

  it('only asks for email when the country already exists', async () => {
    await open({ partyCharacteristic: completeProfile.partyCharacteristic });
    const items = fixture.nativeElement.querySelectorAll('li');
    expect(items.length).toBe(1);
    expect(items[0].textContent.trim()).toBe('ORGANIZATION_PROFILE_NOTICE._contact_email');
  });

  it('only asks for country when an email medium already exists', async () => {
    await open({ contactMedium: completeProfile.contactMedium });
    const items = fixture.nativeElement.querySelectorAll('li');
    expect(items.length).toBe(1);
    expect(items[0].textContent.trim()).toBe('PROFILE._country');
  });

  for (const emailAddress of [undefined, '', 'not-an-email']) {
    it(`only checks that an email medium exists, regardless of its address (${emailAddress})`, async () => {
      await open({
        partyCharacteristic: [{ name: 'country', value: 'any country value' }],
        contactMedium: [{ mediumType: 'email', characteristic: { emailAddress } }]
      });
      expect(component.isOpen).toBeFalse();
    });
  }

  it('accepts an empty country value because only null and undefined count as missing', async () => {
    await open({ ...completeProfile, partyCharacteristic: [{ name: 'country', value: '' }] });
    expect(component.isOpen).toBeFalse();
  });

  for (const value of [null, undefined]) {
    it(`asks for country when its value is ${value}`, async () => {
      await open({ ...completeProfile, partyCharacteristic: [{ name: 'country', value }] });
      expect(component.missingCountry).toBeTrue();
      expect(component.isOpen).toBeTrue();
    });
  }

  it('allows closing with X and does not reopen on ordinary navigation checks', async () => {
    await open();
    fixture.nativeElement.querySelector('[data-cy="closeOrganizationProfileNotice"]').click();
    fixture.detectChanges();
    expect(component.isOpen).toBeFalse();
    await component.checkOrganization();
    http.expectNone(organizationUrl);
    expect(component.isOpen).toBeFalse();
  });

  it('stays open when clicking outside or pressing Escape without saving', async () => {
    await open();
    fixture.nativeElement.querySelector('[role="dialog"]').parentElement.click();
    expect(component.isOpen).toBeTrue();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(component.isOpen).toBeTrue();
    http.expectNone(request => request.method === 'PATCH');
  });

  it('ignores responses from an earlier selection, including switching away and back to the same organization', async () => {
    fixture.detectChanges();
    const oldSecond = http.expectOne(organizationUrl);
    const oldPayment = http.expectOne(paymentInfoUrl);
    session.logged_as = 'first';
    events.emitChangedSession(session);
    const first = http.expectOne(firstOrganizationUrl);
    const firstPayment = http.expectOne(paymentInfoUrl);
    session.logged_as = 'second';
    events.emitChangedSession(session);
    http.expectOne(organizationUrl).flush(completeProfile);
    http.expectOne(paymentInfoUrl).flush({ gatewaysCount: 1 });
    await organizationCheck.calls.mostRecent().returnValue;
    oldSecond.flush({});
    first.flush({});
    await fixture.whenStable();
    expect(component.organizationName).toBe('Second organization');
    expect(component.isOpen).toBeFalse();
    expect(component.checking).toBeFalse();
    expect(oldPayment.cancelled).toBeTrue();
    expect(firstPayment.cancelled).toBeTrue();
  });

  it('shows a dismissible retry message if the initial read fails', async () => {
    fixture.detectChanges();
    http.expectOne(organizationUrl).flush({}, { status: 500, statusText: 'Server error' });
    http.expectOne(paymentInfoUrl).flush({ gatewaysCount: 1 });
    await organizationCheck.calls.first().returnValue;
    expect(component.loadFailed).toBeTrue();
    expect(component.isOpen).toBeTrue();
    component.dismiss();
    expect(component.isOpen).toBeFalse();
  });

  it('offers a retry after a payment lookup fails without treating the failure as a zero count', async () => {
    fixture.detectChanges();
    http.expectOne(organizationUrl).flush(completeProfile);
    http.expectOne(paymentInfoUrl).flush({}, { status: 500, statusText: 'Server error' });
    await organizationCheck.calls.first().returnValue;
    expect(component.loadFailed).toBeTrue();
    expect(component.isOpen).toBeTrue();
    expect(component.missingPaymentInfo).toBeFalse();
    const retry = component.checkOrganization(true);
    http.expectOne(organizationUrl).flush(completeProfile);
    http.expectOne(paymentInfoUrl).flush({ gatewaysCount: 0 });
    await retry;
    expect(component.loadFailed).toBeFalse();
    expect(component.isOpen).toBeTrue();
    expect(component.missingPaymentInfo).toBeTrue();
  });
});
