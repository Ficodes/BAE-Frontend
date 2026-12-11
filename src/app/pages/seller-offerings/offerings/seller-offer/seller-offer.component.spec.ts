import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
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
      'updateProductOffering',
      'deleteProductOffering',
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
      imports: [HttpClientTestingModule, RouterTestingModule, TranslateModule.forRoot()],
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
    .overrideComponent(SellerOfferComponent, {
      set: { template: '' },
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

  it('deleteOffer should permanently delete a draft offer with a DELETE request after confirmation', () => {
    spyOn(component, 'getOffers');
    spyOn(component, 'loadStatusCounts');
    apiSpy.deleteProductOffering.and.returnValue(of(undefined) as any);
    const offer = { id: 'off-3', name: 'Offer Three', lifecycleStatus: 'Active' };

    component.deleteOffer(offer);

    expect(component.deleteConfirmation).toBe(offer);
    expect(component.deleteIsPermanent).toBeTrue();
    expect(component.deleteOfferTitleKey).toBe('OFFERINGS._delete_offer_permanent_title');
    expect(component.deleteOfferDescriptionKey).toBe('OFFERINGS._delete_offer_permanent_desc');
    expect(component.deleteOfferConfirmKey).toBe('OFFERINGS._delete_permanently');
    expect(apiSpy.deleteProductOffering).not.toHaveBeenCalled();

    component.confirmDeleteOffer();

    expect(apiSpy.deleteProductOffering).toHaveBeenCalledOnceWith('off-3');
    expect(apiSpy.updateProductOffering).not.toHaveBeenCalled();
    expect(eventMessageSpy.emitSpecCreated).toHaveBeenCalledWith('OFFERINGS._offer_delete_permanent_success');
    expect(eventMessageSpy.emitProviderStatsTransition).toHaveBeenCalledOnceWith({
      entity: 'productOffering', previousLifecycleStatus: 'Active', nextLifecycleStatus: null
    });
    expect(component.deleteConfirmation).toBeNull();
    expect(component.deleteLoading).toBeFalse();
  });

  it('deleteOffer should keep archiving offers that are not drafts', () => {
    spyOn(component, 'getOffers');
    spyOn(component, 'loadStatusCounts');
    const offer = { id: 'off-6', name: 'Offer Six', lifecycleStatus: 'Retired' };

    component.deleteOffer(offer);
    expect(component.deleteIsPermanent).toBeFalse();
    expect(component.deleteOfferTitleKey).toBe('OFFERINGS._delete_offer_title');
    component.confirmDeleteOffer();

    expect(apiSpy.deleteProductOffering).not.toHaveBeenCalled();
    expect(apiSpy.updateProductOffering).toHaveBeenCalledOnceWith({ lifecycleStatus: 'Obsolete' }, 'off-6');
  });

  it('deleteOffer should explain why a draft offer cannot be deleted', () => {
    const reason = 'The product offering cannot be deleted because it is included in offering bundles';
    apiSpy.deleteProductOffering.and.returnValue(throwError(() => ({ status: 409, error: { error: reason } })) as any);

    component.deleteOffer({ id: 'off-7', lifecycleStatus: 'Active' });
    component.confirmDeleteOffer();

    const [message, type] = eventMessageSpy.emitSpecCreated.calls.mostRecent().args;
    expect(message).toContain('OFFERINGS._offer_delete_permanent_error');
    expect(message).toContain('ERRORS._reason');
    expect(type).toBe('error');
    expect(eventMessageSpy.emitProviderStatsTransition).not.toHaveBeenCalled();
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
