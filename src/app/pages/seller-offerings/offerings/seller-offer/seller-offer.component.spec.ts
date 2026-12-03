import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslateModule } from '@ngx-translate/core';
import { RouterTestingModule } from '@angular/router/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { of, Subject, throwError } from 'rxjs';
import { Router } from '@angular/router';
import { ApiServiceService } from 'src/app/services/product-service.service';
import { PaginationService } from 'src/app/services/pagination.service';
import { LocalStorageService } from 'src/app/services/local-storage.service';
import { EventMessageService } from 'src/app/services/event-message.service';
import { PriceServiceService } from 'src/app/services/price-service.service';
import { environment } from 'src/environments/environment';
import type { OfferingLaunchValidation } from 'src/app/models/offering-launch-validation';

import { SellerOfferComponent } from './seller-offer.component';

describe('SellerOfferComponent', () => {
  let component: SellerOfferComponent;
  let fixture: ComponentFixture<SellerOfferComponent>;
  let messages$: Subject<any>;
  let apiSpy: jasmine.SpyObj<ApiServiceService>;
  let paginationSpy: jasmine.SpyObj<PaginationService>;
  let localStorageSpy: jasmine.SpyObj<LocalStorageService>;
  let eventMessageSpy: jasmine.SpyObj<EventMessageService>;
  let priceServiceSpy: jasmine.SpyObj<PriceServiceService>;

  const routerSpy = jasmine.createSpyObj<Router>('Router', ['navigate']);

  beforeEach(async () => {
    messages$ = new Subject<any>();
    apiSpy = jasmine.createSpyObj<ApiServiceService>('ApiServiceService', [
      'getProductOfferByOwner',
      'getProductById',
      'checkOfferingLaunch',
      'updateProductOffering',
    ]);
    paginationSpy = jasmine.createSpyObj<PaginationService>('PaginationService', ['getItemsPaginated']);
    localStorageSpy = jasmine.createSpyObj<LocalStorageService>('LocalStorageService', ['getObject']);
    eventMessageSpy = jasmine.createSpyObj<EventMessageService>(
      'EventMessageService',
      ['emitSellerCreateOffer', 'emitSellerUpdateOffer', 'emitSellerCreateCustomOffer', 'emitSpecCreated', 'emitProviderStatsTransition'],
      { messages$: messages$.asObservable() }
    );
    priceServiceSpy = jasmine.createSpyObj<PriceServiceService>('PriceServiceService', ['isCustomOffering']);
    priceServiceSpy.isCustomOffering.and.resolveTo(false);
    paginationSpy.getItemsPaginated.and.resolveTo({
      page_check: true,
      items: [],
      nextItems: [],
      page: 0,
    } as any);
    localStorageSpy.getObject.and.returnValue({
      id: 'user-1',
      logged_as: 'user-1',
      partyId: 'party-user',
      organizations: [],
    } as any);
    apiSpy.updateProductOffering.and.returnValue(of({}) as any);

    await TestBed.configureTestingModule({
      schemas: [NO_ERRORS_SCHEMA],
      imports: [CommonModule, HttpClientTestingModule, RouterTestingModule, TranslateModule.forRoot()],
      declarations: [SellerOfferComponent],
      providers: [
        { provide: Router, useValue: routerSpy },
        { provide: ApiServiceService, useValue: apiSpy },
        { provide: PaginationService, useValue: paginationSpy },
        { provide: LocalStorageService, useValue: localStorageSpy },
        { provide: EventMessageService, useValue: eventMessageSpy },
        { provide: PriceServiceService, useValue: priceServiceSpy },
      ]
    })
    .compileComponents();
    
    fixture = TestBed.createComponent(SellerOfferComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('ngOnInit should call initOffers', () => {
    const initSpy = spyOn(component, 'initOffers');

    component.ngOnInit();

    expect(initSpy).toHaveBeenCalled();
  });

  it('constructor subscription should call initOffers on ChangedSession message', () => {
    const initSpy = spyOn(component, 'initOffers');

    messages$.next({ type: 'ChangedSession' });

    expect(initSpy).toHaveBeenCalled();
  });

  it('ngOnDestroy should unsubscribe from ChangedSession stream', () => {
    const initSpy = spyOn(component, 'initOffers');
    component.ngOnDestroy();

    messages$.next({ type: 'ChangedSession' });

    expect(initSpy).not.toHaveBeenCalled();
  });

  it('initOffers should set partyId from user login and call getOffers(false)', () => {
    spyOn(document, 'querySelector').and.returnValue(undefined as any);
    const getOffersSpy = spyOn(component, 'getOffers');
    localStorageSpy.getObject.and.returnValue({
      id: 'user-1',
      logged_as: 'user-1',
      partyId: 'party-user',
      organizations: [],
    } as any);

    component.initOffers();

    expect(component.partyId).toBe('party-user');
    expect(getOffersSpy).toHaveBeenCalledWith(false);
  });

  it('initOffers should set partyId from logged organization', () => {
    spyOn(document, 'querySelector').and.returnValue(undefined as any);
    const getOffersSpy = spyOn(component, 'getOffers');
    localStorageSpy.getObject.and.returnValue({
      id: 'user-1',
      logged_as: 'org-1',
      organizations: [{ id: 'org-1', partyId: 'party-org' }],
    } as any);

    component.initOffers();

    expect(component.partyId).toBe('party-org');
    expect(getOffersSpy).toHaveBeenCalledWith(false);
  });

  it('getOffers should request paginated items and build customMap', async () => {
    component.partyId = 'party-user';
    component.status = ['Active', 'Launched'];
    component.sort = 'name';
    component.isBundle = false;
    component.offers = [];
    component.nextOffers = [];
    paginationSpy.getItemsPaginated.and.resolveTo({
      page_check: false,
      items: [{ id: 'off-1' }, { id: 'off-2' }],
      nextItems: [{ id: 'off-3' }],
      page: 1,
    } as any);
    priceServiceSpy.isCustomOffering.and.callFake(async (offer: any) => offer.id === 'off-1');

    await component.getOffers(false);
    await Promise.resolve();

    expect(paginationSpy.getItemsPaginated).toHaveBeenCalledWith(
      0,
      component.PROD_SPEC_LIMIT,
      false,
      [],
      [],
      {
        filters: ['Active', 'Launched'],
        partyId: 'party-user',
        sort: 'name',
        isBundle: false,
      },
      jasmine.any(Function)
    );
    expect(component.page).toBe(1);
    expect(component.page_check).toBeFalse();
    expect(component.offers.length).toBe(2);
    expect(component.nextOffers.length).toBe(1);
    expect(priceServiceSpy.isCustomOffering).toHaveBeenCalledTimes(2);
    expect(component.customMap['off-1']).toBeTrue();
  });

  it('next should call getOffers(true)', async () => {
    const getOffersSpy = spyOn(component, 'getOffers').and.resolveTo();

    await component.next();

    expect(getOffersSpy).toHaveBeenCalledWith(true);
  });

  it('onStateFilterChange should remove existing filter and reload offers', () => {
    component.status = ['Active', 'Launched'];
    const getOffersSpy = spyOn(component, 'getOffers');

    component.onStateFilterChange('Active');

    expect(component.status).toEqual(['Launched']);
    expect(getOffersSpy).toHaveBeenCalledWith(false);
  });

  it('onStateFilterChange should add non-existing filter and reload offers', () => {
    component.status = ['Active'];
    const getOffersSpy = spyOn(component, 'getOffers');

    component.onStateFilterChange('Launched');

    expect(component.status).toEqual(['Active', 'Launched']);
    expect(getOffersSpy).toHaveBeenCalledWith(false);
  });

  it('onSortChange should set sort and reload offers', () => {
    const getOffersSpy = spyOn(component, 'getOffers');

    component.onSortChange({ target: { value: 'name' } });
    expect(component.sort).toBe('name');
    expect(getOffersSpy).toHaveBeenCalledWith(false);

    component.onSortChange({ target: { value: 'none' } });
    expect(component.sort).toBeUndefined();
  });

  it('onTypeChange should set isBundle and reload offers', () => {
    const getOffersSpy = spyOn(component, 'getOffers');

    component.onTypeChange({ target: { value: 'simple' } });
    expect(component.isBundle).toBeFalse();
    expect(getOffersSpy).toHaveBeenCalledWith(false);

    component.onTypeChange({ target: { value: 'bundle' } });
    expect(component.isBundle).toBeTrue();

    component.onTypeChange({ target: { value: 'all' } });
    expect(component.isBundle).toBeUndefined();
  });

  it('selectTab should map the deleted tab to obsolete offerings', () => {
    const getOffersSpy = spyOn(component, 'getOffers');

    component.selectTab('Deleted');

    expect(component.selectedTab).toBe('Deleted');
    expect(component.status).toEqual(['Obsolete']);
    expect(getOffersSpy).toHaveBeenCalledWith(false);
  });

  it('goToCreate should emit seller create offer event', () => {
    component.goToCreate();
    expect(eventMessageSpy.emitSellerCreateOffer).toHaveBeenCalledWith(true);
  });

  it('goToUpdate should emit seller update offer event', () => {
    const offer = { id: 'off-1' };
    component.goToUpdate(offer);
    expect(eventMessageSpy.emitSellerUpdateOffer).toHaveBeenCalledWith(offer);
  });

  it('goToCreateCustom should emit seller create custom offer event', () => {
    const offer = { id: 'off-2' };
    component.goToCreateCustom(offer);
    expect(eventMessageSpy.emitSellerCreateCustomOffer).toHaveBeenCalledWith(offer);
  });

  it('publishOffer should republish a complete retired offer', () => {
    spyOn(component, 'getOffers');
    spyOn(component, 'loadStatusCounts');
    const offer = {
      id: 'off-retired',
      name: 'Retired offer',
      lifecycleStatus: 'Retired',
      productSpecification: { id: 'spec-1' },
      category: [{ id: 'category-1' }],
      productOfferingTerm: [{ name: 'procurement', description: 'automatic' }]
    };

    component.publishOffer(offer);

    expect(apiSpy.updateProductOffering).toHaveBeenCalledWith({ lifecycleStatus: 'Launched' }, 'off-retired');
    expect(component.getOffers).toHaveBeenCalledWith(false);
    expect(component.loadStatusCounts).toHaveBeenCalled();
  });

  describe('launch validation in the actions menu', () => {
    const offer = {
      id: 'offer-1', name: 'Cloud storage', lifecycleStatus: 'Active',
      productSpecification: { id: 'spec-1' }, category: [{ id: 'category-1' }],
      productOfferingTerm: [{ name: 'procurement', description: 'automatic' }]
    };
    let originalFlag: boolean;
    let refreshReasons: jasmine.Spy<SellerOfferComponent['refreshLaunchReasons']>;

    beforeEach(() => {
      originalFlag = environment.LAUNCH_VALIDATION_ENABLED;
      environment.LAUNCH_VALIDATION_ENABLED = true;
      spyOn(component, 'initOffers');
      refreshReasons = spyOn(component, 'refreshLaunchReasons').and.callThrough();
      component.offers = [offer];
    });

    afterEach(() => { environment.LAUNCH_VALIDATION_ENABLED = originalFlag; });

    function button(selector: string): HTMLButtonElement {
      return fixture.nativeElement.querySelector('[data-cy="' + selector + '"]');
    }

    function toggleRow(index = 0): void {
      fixture.detectChanges();
      const actions = fixture.nativeElement.querySelectorAll('[data-cy="offerActions"] > button');
      actions[index].click();
      fixture.detectChanges();
    }

    async function renderResult(): Promise<void> {
      await fixture.whenStable();
      fixture.detectChanges();
    }

    async function clickRefresh(): Promise<void> {
      const refresh = button('refreshOfferLaunch');
      refresh.click();
      const turns = refresh.querySelector('svg')!.getAnimations();
      const motionAllowed = window.matchMedia('(prefers-reduced-motion: no-preference)').matches;
      expect(turns.length).toBe(motionAllowed ? 1 : 0);
      for (const turn of turns) {
        const effect = turn.effect as KeyframeEffect;
        expect(effect.getTiming().iterations).toBe(1);
        expect(effect.getKeyframes().map(frame => frame['transform'])).toEqual(['rotate(0deg)', 'rotate(360deg)']);
        turn.finish();
      }
      await refreshReasons.calls.mostRecent().returnValue;
      await renderResult();
    }

    it('uses only the existing completeness checks when the feature is off', () => {
      environment.LAUNCH_VALIDATION_ENABLED = false;
      component.offers = [offer, { ...offer, id: 'other', lifecycleStatus: 'Retired', category: [] }];
      toggleRow();
      expect(button('offerPublish').disabled).toBeFalse();
      toggleRow(1);
      expect(button('offerRepublish').disabled).toBeTrue();
      expect(button('offerLaunchReasons')).toBeNull();
      expect(apiSpy.checkOfferingLaunch).not.toHaveBeenCalled();
    });

    it('keeps Publish disabled when only a local requirement is missing', async () => {
      component.offers = [{ ...offer, category: [] }];
      apiSpy.checkOfferingLaunch.and.resolveTo({ canBeLaunched: true, errors: [] });
      toggleRow();
      await renderResult();
      expect(button('offerPublish').disabled).toBeTrue();
      expect(component.launchChecks.get(offer.id)?.groups).toEqual([{ section: 'offering', errors: ['missingCategory'] }]);
      component.publishOffer(component.offers[0]);
      expect(apiSpy.updateProductOffering).not.toHaveBeenCalled();
    });

    it('groups cached reasons and enables Publish after refreshing corrected local and proxy errors', async () => {
      component.offers = [{ ...offer, category: [] }];
      apiSpy.checkOfferingLaunch.and.resolveTo({
        canBeLaunched: false, errors: ['missingSignature', 'missingCertificate', 'missingSignature', 'missingOrganizationCountry']
      });
      toggleRow();
      expect(button('offerPublish').disabled).toBeTrue();
      await renderResult();
      button('offerLaunchReasons').click();
      const dialog: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
      expect(dialog.open).toBeTrue();
      const refresh = button('refreshOfferLaunch');
      expect(dialog.querySelector('header button')).toBe(refresh);
      expect(refresh.textContent?.trim()).toBe('');
      expect(refresh.getAttribute('aria-label')).toBeTruthy();
      expect(dialog.querySelectorAll('footer button').length).toBe(1);
      expect(apiSpy.checkOfferingLaunch).toHaveBeenCalledOnceWith(offer.id);
      expect(component.launchChecks.get(offer.id)?.groups).toEqual([
        { section: 'offering', errors: ['missingCategory'] },
        { section: 'credential', errors: ['missingCertificate', 'missingSignature'] },
        { section: 'organization', errors: ['missingOrganizationCountry'] }
      ]);
      const credential = dialog.querySelectorAll('details')[1];
      credential.querySelector('summary')!.click();
      expect(credential.open).toBeTrue();
      expect(credential.querySelectorAll('li span[aria-hidden="true"]').length).toBe(2);

      apiSpy.checkOfferingLaunch.and.resolveTo({ canBeLaunched: false, errors: ['tokenExpired'] });
      apiSpy.getProductById.and.resolveTo(offer);
      await clickRefresh();
      expect(dialog.open).toBeTrue();
      expect(component.launchChecks.get(offer.id)?.groups).toEqual([{ section: 'credential', errors: ['tokenExpired'] }]);
      expect(button('offerPublish').disabled).toBeTrue();

      apiSpy.checkOfferingLaunch.and.resolveTo({ canBeLaunched: true, errors: [] });
      await clickRefresh();
      expect(apiSpy.getProductById).toHaveBeenCalledOnceWith(offer.id);
      expect(apiSpy.checkOfferingLaunch).toHaveBeenCalledTimes(3);
      expect(dialog.open).toBeFalse();
      expect(button('offerLaunchReasons')).toBeNull();
      expect(button('offerPublish').disabled).toBeFalse();
      expect(document.activeElement).toBe(button('offerPublish'));
      expect(apiSpy.updateProductOffering).not.toHaveBeenCalled();
      button('offerPublish').click();
      expect(apiSpy.updateProductOffering).toHaveBeenCalledOnceWith({ lifecycleStatus: 'Launched' }, offer.id);
    });

    it('keeps a failed check retryable and applies the refreshed result to the retired offer only', async () => {
      component.offers = [offer, { ...offer, id: 'retired', lifecycleStatus: 'Retired' }];
      let finishFirst!: (result: OfferingLaunchValidation) => void;
      apiSpy.checkOfferingLaunch.and.callFake(id => id === offer.id
        ? new Promise(resolve => { finishFirst = resolve; })
        : Promise.reject(new Error('offline')));
      toggleRow();
      toggleRow(1);
      finishFirst({ canBeLaunched: true, errors: [] });
      await renderResult();
      expect(component.canPublish(offer)).toBeTrue();
      expect(button('offerRepublish').disabled).toBeTrue();
      expect(component.launchChecks.get('retired')?.groups).toEqual([{ section: 'validation', errors: ['launchValidationUnavailable'] }]);

      button('offerLaunchReasons').click();
      apiSpy.checkOfferingLaunch.and.resolveTo({ canBeLaunched: true, errors: [] });
      await clickRefresh();
      expect(button('offerRepublish').disabled).toBeFalse();
      expect(apiSpy.updateProductOffering).not.toHaveBeenCalled();
    });

    it('shows updated proxy reasons when publishing is refused after a successful check', async () => {
      apiSpy.checkOfferingLaunch.and.resolveTo({ canBeLaunched: true, errors: [] });
      apiSpy.updateProductOffering.and.returnValue(throwError(() => ({
        status: 403, error: { errors: ['tokenExpired'] }
      })));
      toggleRow();
      await renderResult();
      button('offerPublish').click();
      toggleRow();
      expect(button('offerPublish').disabled).toBeTrue();
      expect(component.launchChecks.get(offer.id)?.groups).toEqual([{ section: 'credential', errors: ['tokenExpired'] }]);
      expect(apiSpy.checkOfferingLaunch).toHaveBeenCalledOnceWith(offer.id);
    });
  });

  it('deleteOffer should archive an active offer with one request after confirmation', () => {
    spyOn(component, 'getOffers');
    spyOn(component, 'loadStatusCounts');
    const offer = { id: 'off-3', name: 'Offer Three', lifecycleStatus: 'Active' };

    component.deleteOffer(offer);

    expect(component.deleteConfirmation).toBe(offer);
    expect(apiSpy.updateProductOffering).not.toHaveBeenCalled();

    component.confirmDeleteOffer();

    expect(apiSpy.updateProductOffering).toHaveBeenCalledWith({ lifecycleStatus: 'Obsolete' }, 'off-3');
    expect(apiSpy.updateProductOffering).toHaveBeenCalledTimes(1);
    expect(component.deleteConfirmation).toBeNull();
    expect(component.deleteLoading).toBeFalse();
  });

  it('cancelDeleteOffer should clear pending delete without calling API', () => {
    const offer = { id: 'off-5', name: 'Offer Five' };

    component.deleteOffer(offer);
    component.cancelDeleteOffer();

    expect(component.deleteConfirmation).toBeNull();
    expect(apiSpy.updateProductOffering).not.toHaveBeenCalled();
  });

  it('hasLongWord should detect words above threshold', () => {
    expect(component.hasLongWord('short words only', 10)).toBeFalse();
    expect(component.hasLongWord('containsaveryverylongword here', 10)).toBeTrue();
    expect(component.hasLongWord(undefined, 10)).toBeFalse();
  });
});
