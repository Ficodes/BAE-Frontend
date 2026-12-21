import { ComponentFixture, fakeAsync, flushMicrotasks, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { RouterTestingModule } from '@angular/router/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { BehaviorSubject, of, throwError } from 'rxjs';

import { OfferComponent } from './offer.component';
import { availableFilters, searchCategoriesConfig } from 'src/app/data/availableFilters';
import { ThemeService } from 'src/app/services/theme.service';
import { AttachmentServiceService } from 'src/app/services/attachment-service.service';
import { UsageServiceService } from 'src/app/services/usage-service.service';
import { ProductSpecServiceService } from 'src/app/services/product-spec-service.service';
import { environment } from 'src/environments/environment';

describe('OfferComponent', () => {
  let component: OfferComponent;
  let fixture: ComponentFixture<OfferComponent>;
  let themeSubject: BehaviorSubject<any>;
  let originalCatalogManagementEnabled: boolean;

  beforeEach(async () => {
    originalCatalogManagementEnabled = environment.CATALOG_MANAGEMENT_ENABLED;
    environment.CATALOG_MANAGEMENT_ENABLED = false;
    availableFilters.splice(0, availableFilters.length);
    searchCategoriesConfig.primaryCategoriesMode = 'catalogFirstLevel';
    searchCategoriesConfig.primaryRootName = '';
    themeSubject = new BehaviorSubject<any>(null);

    await TestBed.configureTestingModule({
      schemas: [NO_ERRORS_SCHEMA],
      imports: [OfferComponent, HttpClientTestingModule, RouterTestingModule, TranslateModule.forRoot()],
      providers: [
        {
          provide: ThemeService,
          useValue: {
            currentTheme$: themeSubject.asObservable(),
            getCurrentThemeConfig: () => themeSubject.value
          }
        }
      ]
    })
    .compileComponents();
    
    fixture = TestBed.createComponent(OfferComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    environment.CATALOG_MANAGEMENT_ENABLED = originalCatalogManagementEnabled;
    availableFilters.splice(0, availableFilters.length);
    searchCategoriesConfig.primaryCategoriesMode = 'catalogFirstLevel';
    searchCategoriesConfig.primaryRootName = '';
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should block forward navigation when the current required step is incomplete', () => {
    component.currentStep = 0;
    component.generalInfoCategoryFilter = {
      name: 'businessDomain',
      label: 'Business domain',
      source: 'categoryRoot',
      rootName: 'Business Domains',
      offerFormPlacement: 'generalInfo'
    };

    expect(component.validateCurrentStep()).toBeFalse();
    component.goToStep(1);
    expect(component.currentStep).toBe(0);

    component.productOfferForm.get('generalInfo')?.patchValue({ name: 'Offer name' });
    component.productOfferForm.patchValue({ prodSpec: { id: 'prod-spec-1' } });
    component.selectedGeneralInfoCategoryFilterOptionId = 'filter-option-1';

    expect(component.validateCurrentStep()).toBeTrue();
  });

  it('should expose category help only when configured by the active theme', () => {
    expect(component.categoryHelpMessage).toBeNull();

    themeSubject.next({
      name: 'BAE',
      workspace: {}
    });

    expect(component.categoryHelpMessage).toBeNull();

    themeSubject.next({
      name: 'DOME',
      workspace: {
        offerForm: {
          categoryHelp: {
            title: 'CREATE_OFFER._cant_find_cat_title',
            description: 'CREATE_OFFER._cant_find_cat_text'
          }
        }
      }
    });

    expect(component.categoryHelpMessage).toEqual({
      title: 'CREATE_OFFER._cant_find_cat_title',
      description: 'CREATE_OFFER._cant_find_cat_text'
    });
  });

  it('should leave directly when leaving offer creation without draft data', () => {
    const goBackSpy = spyOn(component, 'goBack');

    component.onBackClick();

    expect(component.showLeaveModal).toBeFalse();
    expect(goBackSpy).toHaveBeenCalled();
  });

  it('should show the leave modal when leaving offer creation with incomplete draft data', () => {
    const goBackSpy = spyOn(component, 'goBack');
    component.productOfferForm.get('generalInfo')?.patchValue({ name: 'Offer name' });

    component.onBackClick();

    expect(component.showLeaveModal).toBeTrue();
    expect(component.canSaveDraftOffer()).toBeFalse();
    expect(goBackSpy).not.toHaveBeenCalled();
  });

  it('should require minimum mandatory fields before saving a draft', () => {
    expect(component.canSaveDraftOffer()).toBeFalse();

    component.productOfferForm.get('generalInfo')?.patchValue({ name: 'Offer name' });

    expect(component.canSaveDraftOffer()).toBeFalse();

    component.productOfferForm.patchValue({ prodSpec: { id: 'prod-spec-1' } });

    expect(component.canSaveDraftOffer()).toBeTrue();
  });

  it('should require a selected catalog in general info when catalog management is enabled', () => {
    component.catalogManagementEnabled = true;
    component.currentStep = 0;

    component.productOfferForm.get('generalInfo')?.patchValue({ name: 'Offer name' });
    component.productOfferForm.patchValue({ prodSpec: { id: 'prod-spec-1' } });

    expect(component.validateCurrentStep()).toBeFalse();
    expect(component.canSaveDraftOffer()).toBeFalse();

    component.productOfferForm.patchValue({ catalogue: { id: 'catalogue-1' } });
    component.selectedCatalogId = 'catalogue-1';

    expect(component.validateCurrentStep()).toBeTrue();
    expect(component.canSaveDraftOffer()).toBeTrue();
  });

  it('should patch the selected catalog from the general info catalog selector', () => {
    component.availableCatalogs = [
      { id: 'catalogue-1', name: 'Main catalogue' },
      { id: 'catalogue-2', name: 'Secondary catalogue' }
    ];

    component.onCatalogChange({ target: { value: 'catalogue-2' } } as unknown as Event);

    expect(component.selectedCatalogId).toBe('catalogue-2');
    expect(component.autoCatalogue).toEqual({ id: 'catalogue-2', name: 'Secondary catalogue' });
    expect(component.productOfferForm.get('catalogue')?.value).toEqual({ id: 'catalogue-2', name: 'Secondary catalogue' });
  });

  it('should ask for confirmation before unlinking price plans during offer creation', async () => {
    const api = (component as any).api;
    const existingPlan = { id: 'plan-1', href: 'plan-1', name: 'Standard plan', paymentOnline: true };
    const getProductSpecSpy = spyOn(api, 'getProductSpecification').and.resolveTo({
      id: 'prod-spec-2',
      href: 'prod-spec-2',
      name: 'Specification without characteristics',
      productSpecCharacteristic: []
    });
    component.availableProdSpecs = [
      { id: 'prod-spec-1', name: 'Specification with characteristics' },
      { id: 'prod-spec-2', name: 'Specification without characteristics' }
    ];
    component.selectedProdSpecId = 'prod-spec-1';
    component.pricePlans = [existingPlan];
    component.productOfferForm.patchValue({
      prodSpec: { id: 'prod-spec-1' },
      pricePlans: [existingPlan]
    });

    const select = { value: 'prod-spec-2' };
    await component.onProdSpecChange({ target: select } as unknown as Event);

    expect(component.showProdSpecChangeModal).toBeTrue();
    expect(select.value).toBe('prod-spec-1');
    expect(component.selectedProdSpecId).toBe('prod-spec-1');
    expect(component.productOfferForm.get('pricePlans')?.value).toEqual([existingPlan]);
    expect(getProductSpecSpy).not.toHaveBeenCalled();

    await component.confirmProdSpecChange();

    expect(component.showProdSpecChangeModal).toBeFalse();
    expect(component.selectedProdSpecId).toBe('prod-spec-2');
    expect(component.productOfferForm.get('pricePlans')?.value).toEqual([]);
    expect(component.pricePlans).toEqual([]);
  });

  it('should keep the current product specification and price plans when the change is cancelled', async () => {
    const api = (component as any).api;
    const existingPlan = { id: 'plan-1', href: 'plan-1', name: 'Standard plan', paymentOnline: true };
    const getProductSpecSpy = spyOn(api, 'getProductSpecification');
    component.availableProdSpecs = [
      { id: 'prod-spec-1', name: 'Specification with characteristics' },
      { id: 'prod-spec-2', name: 'Specification without characteristics' }
    ];
    component.selectedProdSpecId = 'prod-spec-1';
    component.pricePlans = [existingPlan];
    component.productOfferForm.patchValue({
      prodSpec: { id: 'prod-spec-1' },
      pricePlans: [existingPlan]
    });

    await component.onProdSpecChange({ target: { value: 'prod-spec-2' } } as unknown as Event);
    component.cancelProdSpecChange();

    expect(component.showProdSpecChangeModal).toBeFalse();
    expect(component.pendingProdSpecId).toBeNull();
    expect(component.selectedProdSpecId).toBe('prod-spec-1');
    expect(component.productOfferForm.get('prodSpec')?.value).toEqual({ id: 'prod-spec-1' });
    expect(component.productOfferForm.get('pricePlans')?.value).toEqual([existingPlan]);
    expect(component.pricePlans).toEqual([existingPlan]);
    expect(getProductSpecSpy).not.toHaveBeenCalled();
  });

  it('should offer product specification creation even for an empty list and refresh the list on return', async () => {
    spyOnProperty(document, 'visibilityState').and.returnValue('visible');
    component.partyId = 'seller-1';
    component.generalInfoFormGroup.patchValue({ name: 'Unfinished offering' });
    const getSpecs = spyOn(TestBed.inject(ProductSpecServiceService), 'getProdSpecByUser')
      .and.resolveTo([]);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const trigger: HTMLElement = fixture.nativeElement.querySelector('[data-cy="prodSpecTrigger"]');
    trigger.click();
    const picker = trigger.closest('details')!;
    const link = picker.querySelector('a')!;
    expect(link.pathname + link.search).toBe('/my-offerings?section=productspec');
    expect(link.target).toBe('_blank');
    expect(link.parentElement!.lastElementChild).toBe(link);
    expect(link.getBoundingClientRect().height).toBeGreaterThan(0);
    expect(picker.querySelector('select')!.options.length).toBe(1);
    getSpecs.calls.reset();
    getSpecs.and.resolveTo([{ id: 'spec-1', name: 'New specification' }]);
    document.dispatchEvent(new Event('visibilitychange'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(getSpecs).toHaveBeenCalledOnceWith(0, ['Launched'], 'seller-1');
    const select: HTMLSelectElement = fixture.nativeElement.querySelector('#prodSpecSelect');
    expect(Array.from(select.options).map(option => option.value)).toEqual(['', 'spec-1']);
    expect(component.selectedProdSpecId).toBe('');
    expect(component.generalInfoFormGroup.get('name')?.value).toBe('Unfinished offering');
  });

  it('should disable and ignore product specification changes when updating an offer', async () => {
    spyOn<any>(component, 'loadUsageSpecs').and.resolveTo();
    spyOn(component, 'loadAvailableProdSpecs').and.resolveTo();
    spyOn(component, 'loadGeneralInfoCategoryFilterOptions').and.resolveTo();
    spyOn(component, 'loadCategories').and.resolveTo();
    spyOn(component, 'loadOfferData').and.resolveTo();
    const api = (component as any).api;
    const getProductSpecSpy = spyOn(api, 'getProductSpecification');
    const existingPlan = { id: 'plan-1', href: 'plan-1', name: 'Standard plan', paymentOnline: true };
    component.formType = 'update';
    component.partyId = 'party-1';
    component.offer = { id: 'offer-1', productSpecification: { id: 'prod-spec-1' } };
    component.availableProdSpecs = [
      { id: 'prod-spec-1', name: 'Current specification' },
      { id: 'prod-spec-2', name: 'Other specification' }
    ];
    component.selectedProdSpecId = 'prod-spec-1';
    component.pricePlans = [existingPlan];
    component.productOfferForm.patchValue({
      prodSpec: { id: 'prod-spec-1' },
      pricePlans: [existingPlan]
    });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const select: HTMLSelectElement = fixture.nativeElement.querySelector('#prodSpecSelect');
    expect(select).not.toBeNull();
    expect(select.disabled).toBeTrue();
    const picker = select.closest('details')!;
    picker.querySelector('summary')!.click();
    expect(picker.querySelector('a')!.getBoundingClientRect().height).toBeGreaterThan(0);
    expect(fixture.nativeElement.querySelector('[data-cy="productSpecUpdateLocked"]')).not.toBeNull();

    select.value = 'prod-spec-2';
    await component.onProdSpecChange({ target: select } as unknown as Event);

    expect(select.value).toBe('prod-spec-1');
    expect(component.showProdSpecChangeModal).toBeFalse();
    expect(component.selectedProdSpecId).toBe('prod-spec-1');
    expect(component.productOfferForm.get('prodSpec')?.value).toEqual({ id: 'prod-spec-1' });
    expect(component.productOfferForm.get('pricePlans')?.value).toEqual([existingPlan]);
    expect(component.pricePlans).toEqual([existingPlan]);
    expect(getProductSpecSpy).not.toHaveBeenCalled();
  });

  it('should only auto-select launched catalogs when catalog management is disabled', async () => {
    const api = (component as any).api;
    const launchedCatalog = { id: 'catalogue-launched', name: 'Published catalogue', lifecycleStatus: 'Launched' };
    const getCatalogsSpy = spyOn(api, 'getCatalogsByUser').and.returnValue(Promise.resolve([launchedCatalog]));

    component.catalogManagementEnabled = false;
    component.partyId = 'party-1';

    const catalogue = await component.ensureCatalogue();

    expect(getCatalogsSpy).toHaveBeenCalledOnceWith(0, undefined, ['Launched'], 'party-1');
    expect(catalogue).toBe(launchedCatalog);
    expect(component.productOfferForm.get('catalogue')?.value).toBe(launchedCatalog);
  });

  it('should create an offer in the catalog selected in general info when catalog management is enabled', async () => {
    const api = (component as any).api;
    const postSpy = spyOn(api, 'postProductOffering').and.returnValue(of({ id: 'offer-1' }));
    component.catalogManagementEnabled = true;
    component.autoCatalogue = { id: 'fallback-catalogue' };
    component.productOfferForm.get('generalInfo')?.patchValue({
      name: 'Offer name',
      version: '1.0'
    });
    component.productOfferForm.patchValue({
      prodSpec: { id: 'prod-spec-1' },
      catalogue: { id: 'selected-catalogue', name: 'Selected catalogue' },
      category: [],
      pricePlans: []
    });

    await (component as any).saveOffer(() => {});

    expect(postSpy).toHaveBeenCalled();
    expect(postSpy.calls.mostRecent().args[1]).toBe('selected-catalogue');
  });

  it('should keep the leave modal open when save draft is requested without mandatory fields', async () => {
    const saveDraftSpy = spyOn(component as any, 'saveOffer');
    const goBackSpy = spyOn(component, 'goBack');
    component.showLeaveModal = true;

    await component.confirmLeave();

    expect(saveDraftSpy).not.toHaveBeenCalled();
    expect(goBackSpy).not.toHaveBeenCalled();
    expect(component.showLeaveModal).toBeTrue();
  });

  it('should discard draft changes without saving them', () => {
    const saveDraftSpy = spyOn(component as any, 'saveOffer');
    const goBackSpy = spyOn(component, 'goBack');
    component.showLeaveModal = true;

    component.discardLeave();

    expect(saveDraftSpy).not.toHaveBeenCalled();
    expect(goBackSpy).toHaveBeenCalled();
    expect(component.showLeaveModal).toBeFalse();
  });

  it('should upload selected terms files and include their URLs as offering terms when saving a draft', async () => {
    const attachmentService = TestBed.inject(AttachmentServiceService);
    const uploadSpy = spyOn(attachmentService, 'uploadFile').and.returnValue(of({ content: 'https://files.example/terms.pdf' }));
    const api = (component as any).api;
    const postSpy = spyOn(api, 'postProductOffering').and.returnValue(of({ id: 'offer-1' }));

    component.autoCatalogue = { id: 'catalogue-1' };
    component.productOfferForm.get('generalInfo')?.patchValue({ name: 'Offer name' });
    component.productOfferForm.patchValue({ prodSpec: { id: 'prod-spec-1' } });
    component.productOfferForm.get('license')?.patchValue({ description: 'License text' });
    component.tcAttachments = [{
      name: 'terms.pdf',
      file: new File(['terms'], 'terms.pdf', { type: 'application/pdf' })
    } as any];

    await (component as any).saveOffer(() => {});

    expect(uploadSpy).toHaveBeenCalled();
    const offerPayload = postSpy.calls.mostRecent().args[0] as any;
    expect(offerPayload.productOfferingTerm).toContain(jasmine.objectContaining({
      name: 'License',
      description: 'License text'
    }));
    expect(offerPayload.productOfferingTerm).toContain(jasmine.objectContaining({
      name: 'terms-file',
      description: 'https://files.example/terms.pdf'
    }));
  });

  it('should keep the price plans and procurement mode entered so far when saving a draft', async () => {
    const api = (component as any).api;
    const postPriceSpy = spyOn(api, 'postOfferingPrice').and.returnValue(of({ id: 'urn:price:1' }));
    const postOfferSpy = spyOn(api, 'postProductOffering').and.returnValue(of({ id: 'offer-1' }));

    component.autoCatalogue = { id: 'catalogue-1' };
    component.productOfferForm.get('generalInfo')?.patchValue({ name: 'Offer name' });
    component.productOfferForm.patchValue({
      prodSpec: { id: 'prod-spec-1' },
      pricePlans: [{ id: 'temp-id:1', name: 'Tailored plan', priceType: 'custom', priceComponents: [] }]
    });
    component.productOfferForm.get('procurementMode')?.patchValue({ mode: 'automatic' });

    await (component as any).saveOffer(() => {});

    expect(postPriceSpy).toHaveBeenCalledTimes(1);
    const offerPayload = postOfferSpy.calls.mostRecent().args[0] as any;
    expect(offerPayload.productOfferingPrice).toEqual([{ id: 'urn:price:1', href: 'urn:price:1' }]);
    expect(offerPayload.productOfferingTerm).toContain(jasmine.objectContaining({
      name: 'procurement',
      description: 'automatic'
    }));
  });

  it('should not add a License term when no licence has been filled in', async () => {
    const api = (component as any).api;
    const postOfferSpy = spyOn(api, 'postProductOffering').and.returnValue(of({ id: 'offer-1' }));

    component.autoCatalogue = { id: 'catalogue-1' };
    component.productOfferForm.get('generalInfo')?.patchValue({ name: 'Offer name' });
    component.productOfferForm.patchValue({ prodSpec: { id: 'prod-spec-1' } });

    await (component as any).saveOffer(() => {});

    const terms = (postOfferSpy.calls.mostRecent().args[0] as any).productOfferingTerm;
    expect(terms.some((term: any) => term.name === 'License')).toBeFalse();
  });

  it('should replace the License term on update and remove it when the licence is cleared', () => {
    const payload: any = {
      productOfferingTerm: [
        { name: 'License', description: 'Old licence' },
        { name: 'procurement', description: 'manual' }
      ]
    };

    (component as any).setLicenseTerm(payload, 'New licence');
    expect(payload.productOfferingTerm).toEqual([
      { name: 'License', description: 'New licence' },
      { name: 'procurement', description: 'manual' }
    ]);

    (component as any).setLicenseTerm(payload, '');
    expect(payload.productOfferingTerm).toEqual([{ name: 'procurement', description: 'manual' }]);
  });

  it('should not create the draft prices again when retrying a failed draft save', async () => {
    const api = (component as any).api;
    const postPriceSpy = spyOn(api, 'postOfferingPrice').and.returnValue(of({ id: 'urn:price:1' }));
    const postOfferSpy = spyOn(api, 'postProductOffering').and.returnValues(
      throwError(() => new Error('offer failed')),
      of({ id: 'offer-1' })
    );

    component.autoCatalogue = { id: 'catalogue-1' };
    component.productOfferForm.get('generalInfo')?.patchValue({ name: 'Offer name' });
    component.productOfferForm.patchValue({
      prodSpec: { id: 'prod-spec-1' },
      pricePlans: [{ id: 'temp-id:1', name: 'Tailored plan', priceType: 'custom', priceComponents: [] }]
    });

    await (component as any).saveOffer(() => {});
    expect(component.showError).toBeTrue();
    await (component as any).saveOffer(() => {});

    expect(postPriceSpy).toHaveBeenCalledTimes(1);
    expect((postOfferSpy.calls.mostRecent().args[0] as any).productOfferingPrice)
      .toEqual([{ id: 'urn:price:1', href: 'urn:price:1' }]);
  });

  it('should require at least one tailored price plan when tailored tier is selected', () => {
    component.currentStep = 3;
    component.selectedPriceTier = 'tailored';

    expect(component.validateCurrentStep()).toBeFalse();
    expect(component.completedStep(3)).toBeFalse();

    component.productOfferForm.patchValue({
      pricePlans: [{ id: 'plan-1', priceType: 'custom' }]
    });

    expect(component.validateCurrentStep()).toBeTrue();
    expect(component.completedStep(3)).toBeTrue();
  });

  it('should require at least one online price plan when online tier is selected', () => {
    component.currentStep = 3;
    component.selectedPriceTier = 'online';

    expect(component.validateCurrentStep()).toBeFalse();

    component.productOfferForm.patchValue({
      pricePlans: [{ id: 'plan-1', paymentOnline: true }]
    });

    expect(component.validateCurrentStep()).toBeTrue();
  });

  it('should lock the currency and price components only while Free Plan is on in Flex', () => {
    spyOn(component, 'ngOnInit').and.resolveTo();
    component.currentStep = 3;
    component.selectPriceTier('online');
    component.selectedNewPlanType = 'flex';
    component.confirmSelectPlanType();
    component.paidPricePlanForm.patchValue({ name: 'Starter', description: 'Basic access', currency: 'USD' });
    fixture.detectChanges();

    const toggle = fixture.nativeElement.querySelector('[data-cy="freePlanToggle"]');
    toggle.click();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    expect(fixture.nativeElement.querySelector('#paidCurrency').matches(':disabled')).toBeTrue();
    expect(fixture.nativeElement.querySelector('[data-cy="addPriceComponent"]').matches(':disabled')).toBeTrue();
    expect(component.paidPricePlanForm.value.currency).toBe('EUR');
    expect(component.paidPriceComponents).toEqual([jasmine.objectContaining({
      name: 'free plan component', priceType: 'one time', price: 0, currency: 'EUR'
    })]);
    expect(component.canSaveCurrentPricePlanForm()).toBeTrue();

    toggle.click();
    fixture.detectChanges();
    expect(component.paidPriceComponents).toEqual([]);
    expect(fixture.nativeElement.querySelector('#paidCurrency').matches(':disabled')).toBeFalse();
    expect(fixture.nativeElement.querySelector('[data-cy="addPriceComponent"]').matches(':disabled')).toBeFalse();
    expect(component.canSaveCurrentPricePlanForm()).toBeFalse();
  });

  it('should keep Free Plan disabled until the seller removes every existing component', () => {
    spyOn(component, 'ngOnInit').and.resolveTo();
    component.currentStep = 3;
    component.selectedNewPlanType = 'flex';
    component.confirmSelectPlanType();
    const existing = { id: 'setup', name: 'Setup', priceType: 'one time', price: 0, currency: 'EUR' };
    component.paidPriceComponents = [existing, { id: 'monthly', priceType: 'recurring', price: 15 }];
    fixture.detectChanges();
    const toggle = fixture.nativeElement.querySelector('[data-cy="freePlanToggle"]');
    expect(toggle.disabled).toBeTrue();
    component.removePriceComponent(1);
    fixture.detectChanges();
    expect(toggle.disabled).toBeTrue();
    component.toggleFreePlan();
    expect(component.paidPriceComponents).toEqual([existing]);
    component.removePriceComponent(0);
    fixture.detectChanges();
    expect(toggle.disabled).toBeFalse();
  });

  it('should require at least 0.01 for a Standard component even when it is the only one', () => {
    spyOn(component, 'ngOnInit').and.resolveTo();
    component.pricePlanFormType = 'standard';
    component.openAddPriceComponentModal();
    component.priceComponentForm.patchValue({ name: 'Setup', priceType: 'one time' });
    fixture.detectChanges();

    const price: HTMLInputElement = fixture.nativeElement.querySelector('[data-cy="pcBasePrice"]');
    const save: HTMLButtonElement = fixture.nativeElement.querySelector('[data-cy="pcSave"]');
    price.value = '0';
    price.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(save.disabled).toBeTrue();
    component.savePriceComponent();
    expect(component.paidPriceComponents).toEqual([]);

    price.value = '0.01';
    price.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(save.disabled).toBeFalse();
  });

  it('should reject zero for every price type when editing a Flex component', () => {
    component.pricePlanFormType = 'flex';
    const setup = { id: 's', name: 'Setup', priceType: 'one time', price: 5 };
    component.paidPriceComponents = [setup];
    component.editPriceComponent(setup, 0);

    for (const { id } of component.priceTypeOptions) {
      component.priceComponentForm.patchValue({ priceType: id, basePrice: 0 });
      expect(component.canSavePriceComponent()).toBeFalse();
      component.priceComponentForm.patchValue({ basePrice: 0.01 });
      expect(component.canSavePriceComponent()).toBeTrue();
    }
  });

  it('should validate the Flex tier price independently of the hidden base price', () => {
    component.pricePlanFormType = 'flex';
    component.productOfferForm.patchValue({
      prodSpec: { productSpecCharacteristic: [{
        id: 'size', name: 'Size', productSpecCharacteristicValue: [{ valueFrom: 0, valueTo: 10 }]
      }] }
    });
    component.openAddPriceComponentModal();
    component.priceComponentForm.patchValue({ configOption: 'size', basePrice: 0 });
    component.onConfigOptionChange();
    component.addTier();
    component.tierForm.patchValue({ priceType: 'one time', price: 0 });
    expect(component.canSaveTier()).toBeFalse();
    component.saveTier();
    expect(component.flexTiers).toEqual([]);

    component.tierForm.patchValue({ price: 0.01 });
    component.saveTier();
    expect(component.canSavePriceComponent()).toBeTrue();
    component.priceComponentForm.patchValue({ configOption: '' });
    component.onConfigOptionChange();
    expect(component.priceComponentForm.get('basePrice')?.hasError('min')).toBeTrue();
  });

  it('should require a Standard profile and save it on the plan with one free component', fakeAsync(() => {
    const api = (component as any).api;
    const post = spyOn(api, 'postOfferingPrice').and.returnValues(
      of({ id: 'zero', name: 'free plan component' }), of({ id: 'plan' })
    );
    const postOffer = spyOn(api, 'postProductOffering').and.returnValue(of({ id: 'offer' }));
    spyOn(component, 'goBack');
    component.autoCatalogue = { id: 'catalogue' };
    component.productOfferForm.patchValue({
      generalInfo: { name: 'Free offer' },
      prodSpec: { id: 'spec', productSpecCharacteristic: [{
        id: 'managed', name: 'Managed', productSpecCharacteristicValue: [{ value: true }, { value: false }]
      }] }
    });
    component.selectedNewPlanType = 'standard';
    component.confirmSelectPlanType();
    component.paidPricePlanForm.patchValue({ name: 'Starter', description: 'Basic access' });
    component.toggleFreePlan();
    expect(component.canSaveCurrentPricePlanForm()).toBeFalse();
    component.openConfigProfileModal();
    component.saveConfigProfile();
    component.saveCurrentPricePlanForm();

    component.confirmLeave();
    flushMicrotasks();
    expect(post).toHaveBeenCalledTimes(2);
    expect(post.calls.argsFor(0)[0]).toEqual(jasmine.objectContaining({
      name: 'free plan component', isBundle: false, priceType: 'one time', price: { unit: 'EUR', value: 0 }
    }));
    expect(post.calls.argsFor(1)[0]).toEqual(jasmine.objectContaining({
      isBundle: true,
      bundledPopRelationship: [jasmine.objectContaining({ id: 'zero' })],
      prodSpecCharValueUse: [jasmine.objectContaining({
        id: 'managed', productSpecCharacteristicValue: [{ value: false, isDefault: true }]
      })]
    }));
    expect(postOffer).toHaveBeenCalledWith(jasmine.objectContaining({
      productOfferingPrice: [jasmine.objectContaining({ id: 'plan' })]
    }), 'catalogue');
  }));

  it('should restore Free Plan on edit and reuse the saved component when switched off and on', async () => {
    const getPrice = spyOn((component as any).api, 'getOfferingPrice');
    getPrice.withArgs('plan').and.resolveTo({
      id: 'plan', name: 'Starter', description: 'Basic access', isBundle: true,
      bundledPopRelationship: [{ id: 'zero' }],
      prodSpecCharValueUse: [{ id: 'size', name: 'Size', productSpecCharacteristicValue: [{ value: 0, isDefault: true }] }]
    });
    getPrice.withArgs('zero').and.resolveTo({
      id: 'zero', name: 'free plan component', priceType: 'one time', price: { value: '0.00', unit: 'EUR' }
    });
    component.formType = 'update';
    component.offer = { productOfferingPrice: [{ id: 'plan' }] };
    await component.loadOfferData();
    component.editPricePlan(component.currentTierPricePlans[0]);
    expect(component.pricePlanFormType).toBe('standard');
    expect(component.paidProductProfile.value[0].selectedValue).toBe(0);
    expect(component.freePlanEnabled).toBeTrue();
    component.toggleFreePlan();
    component.toggleFreePlan();
    expect(component.paidPriceComponents).toEqual([jasmine.objectContaining({ id: 'zero' })]);
  });

  it('should disable standard plans when the product specification has no configuration options', () => {
    spyOn(component, 'ngOnInit').and.resolveTo();
    component.showSelectPlanTypeModal = true;
    fixture.detectChanges();

    const standardPlanButton: HTMLButtonElement = fixture.nativeElement.querySelector('[data-cy="standardPlanType"]');
    expect(standardPlanButton.disabled).toBeTrue();
    expect(fixture.nativeElement.querySelector('[data-cy="standardPlanConfigurationHint"]')).not.toBeNull();

    component.selectedNewPlanType = 'standard';
    component.confirmSelectPlanType();
    expect(component.pricePlanFormType).toBeNull();
    expect(component.pricePlanFormMode).toBe('list');

    component.productOfferForm.patchValue({
      prodSpec: {
        productSpecCharacteristic: [{
          id: 'char-1',
          name: 'Region',
          productSpecCharacteristicValue: [{ value: 'EU' }]
        }]
      }
    });
    fixture.detectChanges();

    expect(standardPlanButton.disabled).toBeFalse();
    expect(fixture.nativeElement.querySelector('[data-cy="standardPlanConfigurationHint"]')).toBeNull();
  });

  it('should block saving a standard paid plan without description, complete profile, and price component', () => {
    component.pricePlanFormType = 'standard';
    component.paidPricePlanForm.patchValue({
      name: 'Basic plan',
      description: '',
      currency: 'EUR'
    });
    component.productOfferForm.patchValue({
      prodSpec: {
        productSpecCharacteristic: [
          {
            id: 'char-1',
            name: 'Region',
            productSpecCharacteristicValue: [{ value: 'EU' }]
          }
        ]
      }
    });

    expect(component.canSavePaidPricePlan()).toBeFalse();

    component.paidPricePlanForm.patchValue({ description: 'Basic plan description' });

    expect(component.canSavePaidPricePlan()).toBeFalse();

    component.paidProductProfile.push((component as any).fb.group({
      id: ['char-1'],
      name: ['Region'],
      selectedValue: ['EU']
    }));

    expect(component.canSavePaidPricePlan()).toBeFalse();

    component.paidPriceComponents = [{ id: 'pc-1', name: 'Monthly', price: 10, priceType: 'recurring' }];

    expect(component.canSavePaidPricePlan()).toBeTrue();
  });

  it('should require every configuration profile value before saving the profile modal', () => {
    component.productOfferForm.patchValue({
      prodSpec: {
        productSpecCharacteristic: [
          {
            id: 'char-1',
            name: 'Region',
            productSpecCharacteristicValue: [{ value: 'EU' }]
          },
          {
            id: 'char-2',
            name: 'Size',
            productSpecCharacteristicValue: [{ value: 'Small' }]
          }
        ]
      }
    });

    component.openConfigProfileModal();

    expect(component.canSaveConfigProfile()).toBeFalse();

    component.configProfileSelectedValues.at(0).patchValue({ selectedValue: 'EU' });

    expect(component.canSaveConfigProfile()).toBeFalse();

    component.configProfileSelectedValues.at(1).patchValue({ selectedValue: 'Small' });

    expect(component.canSaveConfigProfile()).toBeTrue();
  });

  describe('configuration profile and constraint exclusivity', () => {
    const profileValues = [
      { id: 'char-region', name: 'Region', selectedValue: 'EU' },
      { id: 'char-users', name: 'Users', selectedValue: 1 }
    ];
    const button = (selector: string): HTMLButtonElement => fixture.nativeElement.querySelector(`[data-cy="${selector}"]`);

    beforeEach(() => {
      spyOn(component, 'ngOnInit').and.resolveTo();
      component.currentStep = component.steps.indexOf('CREATE_OFFER._step_price_plans');
      component.pricePlanFormMode = 'form';
      component.pricePlanFormType = 'standard';
      component.paidPricePlanForm.patchValue({ name: 'Plan', description: 'Plan description' });
      component.paidPriceComponents = [{ id: 'component-1', name: 'Base fee', price: 5, priceType: 'one time' }];
      component.productOfferForm.patchValue({ prodSpec: { productSpecCharacteristic: [
        { id: 'char-region', name: 'Region', productSpecCharacteristicValue: [{ value: 'EU', isDefault: true }, { value: 'US' }] },
        { id: 'char-users', name: 'Users', productSpecCharacteristicValue: [{ valueFrom: 1, valueTo: 10 }] }
      ] } });
    });

    it('should disable constraints only after saving the configuration profile', () => {
      fixture.detectChanges();
      button('setConfigProfile').click();
      component.closeConfigProfileModal();
      fixture.detectChanges();
      expect(button('choosePricePlanCharacteristics').disabled).toBeFalse();

      button('setConfigProfile').click();
      fixture.detectChanges();
      button('configProfileSave').click();
      fixture.detectChanges();

      expect(component.paidProductProfile.getRawValue()).toEqual(profileValues);
      expect(button('choosePricePlanCharacteristics').disabled).toBeTrue();
      expect(button('editConfigProfile').disabled).toBeFalse();
      button('choosePricePlanCharacteristics').click();
      component.openPricePlanCharacteristicsModal();
      expect(component.showPricePlanCharacteristicsModal).toBeFalse();
      expect(component.canSavePaidPricePlan()).toBeTrue();
    });

    it('should also block constraints when an existing profile is incomplete', () => {
      component.paidProductProfile.push((component as any).fb.group({
        id: 'char-region', name: 'Region', selectedValue: null
      }));
      fixture.detectChanges();

      expect(component.hasConfiguredProfile()).toBeFalse();
      expect(button('choosePricePlanCharacteristics').disabled).toBeTrue();
      component.openPricePlanCharacteristicsModal();
      expect(component.showPricePlanCharacteristicsModal).toBeFalse();
    });

    it('should reject a stale constraint dialog without pruning the saved profile', () => {
      component.openPricePlanCharacteristicsModal();
      component.togglePricePlanCharacteristic(0);
      component.openConfigProfileModal();
      component.saveConfigProfile();
      component.savePricePlanCharacteristics();

      expect(component.paidPricePlanForm.get('forbiddenCharacteristic')?.value).toEqual([]);
      expect(component.paidProductProfile.getRawValue()).toEqual(profileValues);
    });

    [
      { label: 'whole-characteristic', constraint: { id: 'char-region', name: 'Region' } },
      { label: 'partial-value', constraint: { id: 'char-region', name: 'Region', productSpecCharacteristicValue: [{ value: 'EU' }] } },
      { label: 'range', constraint: { id: 'char-users', name: 'Users', productSpecCharacteristicValue: [{ valueFrom: 1, valueTo: 2 }] } }
    ].forEach(({ label, constraint }) => {
      it(`should block the profile for a ${label} constraint and unlock it after explicit removal`, () => {
        component.paidPricePlanForm.patchValue({ forbiddenCharacteristic: [constraint] });
        fixture.detectChanges();

        expect(button('setConfigProfile').disabled).toBeTrue();
        expect(button('choosePricePlanCharacteristics').disabled).toBeFalse();
        button('setConfigProfile').click();
        component.openConfigProfileModal();
        expect(component.showConfigProfileModal).toBeFalse();
        expect(component.paidProductProfile.length).toBe(0);

        button('removePricePlanConstraints').click();
        fixture.detectChanges();
        expect(button('setConfigProfile').disabled).toBeFalse();
        button('setConfigProfile').click();
        expect(component.showConfigProfileModal).toBeTrue();
      });
    });

    it('should reject a stale profile dialog after constraints have been configured', () => {
      component.openConfigProfileModal();
      component.paidPricePlanForm.patchValue({ forbiddenCharacteristic: [{ id: 'char-region', name: 'Region' }] });
      fixture.detectChanges();

      expect(button('configProfileSave').disabled).toBeTrue();
      component.saveConfigProfile();
      expect(component.paidProductProfile.length).toBe(0);
      expect(component.hasPricePlanConstraints()).toBeTrue();
    });

    it('should preserve an API-loaded profile and components when resolving an existing conflict', () => {
      const plan = {
        id: 'plan-1', name: 'Plan', description: 'Plan description', currency: 'EUR',
        forbiddenCharacteristic: [{ id: 'char-region', name: 'Region' }],
        productProfile: (component as any).fb.group({
          selectedValues: (component as any).fb.array(profileValues.map(value => (component as any).fb.group(value)))
        }),
        priceComponents: component.paidPriceComponents.slice()
      };
      component.productOfferForm.patchValue({ pricePlans: [plan] });
      component.startEditPaidPricePlan(plan);
      const componentsBeforeRemoval = component.paidPriceComponents.map(price => ({ ...price }));
      fixture.detectChanges();

      expect(component.paidProductProfile.getRawValue()).toEqual(profileValues);
      expect(component.canSavePaidPricePlan()).toBeFalse();
      expect(button('choosePricePlanCharacteristics').disabled).toBeTrue();
      expect(button('setConfigProfile').disabled).toBeTrue();
      button('removePricePlanConstraints').click();
      fixture.detectChanges();

      expect(component.paidProductProfile.getRawValue()).toEqual(profileValues);
      expect(component.paidPriceComponents).toEqual(componentsBeforeRemoval);
      expect(button('editConfigProfile').disabled).toBeFalse();
      expect(component.canSavePaidPricePlan()).toBeTrue();
    });

    it('should block editing and saving a complete profile combined with a partial constraint', () => {
      component.openConfigProfileModal();
      component.saveConfigProfile();
      component.paidPricePlanForm.patchValue({ forbiddenCharacteristic: [{
        id: 'char-region', name: 'Region', productSpecCharacteristicValue: [{ value: 'US' }]
      }] });
      fixture.detectChanges();

      expect(component.hasCompleteConfiguredProfile()).toBeTrue();
      expect(button('editConfigProfile').disabled).toBeTrue();
      expect(component.canSavePaidPricePlan()).toBeFalse();
      component.savePaidPricePlan();
      expect(component.productOfferForm.get('pricePlans')?.value).toEqual([]);
    });

    it('should unlink a removed constraint in the plan PATCH while retaining its profile and discounts', async () => {
      const api = (component as any).api;
      const updateSpy = spyOn(api, 'updateOfferingPrice').and.returnValue(of({ id: 'plan-1' }));
      const postSpy = spyOn(api, 'postOfferingPrice');
      const discountRef = { id: 'discount-1', relationshipType: 'discount' };

      await (component as any).persistPricePlan({
        id: 'plan-1', name: 'Plan', constraintPriceId: 'constraint-1',
        forbiddenCharacteristic: [],
        popRelationship: [{ id: 'constraint-1', relationshipType: 'constraint' }, discountRef],
        productProfile: { selectedValues: [profileValues[0]] },
        priceComponents: []
      });

      expect(postSpy).not.toHaveBeenCalled();
      expect(updateSpy).toHaveBeenCalledTimes(1);
      expect(updateSpy).toHaveBeenCalledWith(jasmine.objectContaining({
        popRelationship: [discountRef],
        prodSpecCharValueUse: [jasmine.objectContaining({
          id: 'char-region', name: 'Region', productSpecCharacteristicValue: [{ value: 'EU', isDefault: true }]
        })]
      }), 'plan-1');
    });
  });

  it('should initialize price plan characteristics as allowed except existing forbidden characteristics', () => {
    component.productOfferForm.patchValue({
      prodSpec: {
        productSpecCharacteristic: [
          { id: 'char-region', name: 'Region', productSpecCharacteristicValue: [{ value: 'EU' }] },
          { id: 'char-size', name: 'Size', productSpecCharacteristicValue: [{ value: 'Small' }] }
        ]
      }
    });
    component.paidPricePlanForm.patchValue({
      forbiddenCharacteristic: [{ id: 'char-size', name: 'Size' }]
    });

    component.openPricePlanCharacteristicsModal();

    expect(component.pricePlanCharacteristicSelection).toEqual([
      {
        id: 'char-region',
        name: 'Region',
        allowed: true,
        sourceValues: [{ value: 'EU' }],
        allowedValues: [{ value: 'EU' }]
      },
      {
        id: 'char-size',
        name: 'Size',
        allowed: false,
        sourceValues: [{ value: 'Small' }],
        allowedValues: [{ value: 'Small' }]
      }
    ]);
  });

  it('should save disabled characteristics and remove them from price component options', () => {
    component.productOfferForm.patchValue({
      prodSpec: {
        productSpecCharacteristic: [
          { id: 'char-region', name: 'Region', productSpecCharacteristicValue: [{ value: 'EU' }] },
          { id: 'char-size', name: 'Size', productSpecCharacteristicValue: [{ value: 'Small' }] }
        ]
      }
    });
    component.openPricePlanCharacteristicsModal();

    component.togglePricePlanCharacteristic(1);
    component.savePricePlanCharacteristics();

    expect(component.paidPricePlanForm.get('forbiddenCharacteristic')?.value).toEqual([
      { id: 'char-size', name: 'Size' }
    ]);
    expect(component.prodSpecCharacteristics.map((characteristic: any) => characteristic.name)).toEqual(['Region']);
  });

  it('should save unchecked values as a partial constraint and remove only those values from price components', () => {
    component.productOfferForm.patchValue({
      prodSpec: {
        productSpecCharacteristic: [{
          id: 'char-region',
          name: 'Region',
          productSpecCharacteristicValue: [
            { value: 'EU', isDefault: true },
            { value: 'US', isDefault: false }
          ]
        }]
      }
    });
    component.openPricePlanCharacteristicsModal();

    component.togglePricePlanCharacteristicValue(0, 0);
    component.savePricePlanCharacteristics();

    expect(component.paidPricePlanForm.get('forbiddenCharacteristic')?.value).toEqual([{
      id: 'char-region',
      name: 'Region',
      productSpecCharacteristicValue: [{ value: 'EU' }]
    }]);
    expect(component.prodSpecCharacteristics[0].productSpecCharacteristicValue).toEqual([
      { value: 'US', isDefault: true }
    ]);
  });

  it('should persist the excluded part of an effective price plan range', () => {
    component.productOfferForm.patchValue({
      prodSpec: {
        productSpecCharacteristic: [{
          id: 'char-vcores',
          name: 'vCores',
          productSpecCharacteristicValue: [{ valueFrom: 1, valueTo: 386, isDefault: true }]
        }]
      }
    });
    component.openPricePlanCharacteristicsModal();

    component.setPricePlanCharacteristicRange(
      component.pricePlanCharacteristicSelection[0],
      'valueFrom',
      { target: { value: '4' } } as any
    );
    component.savePricePlanCharacteristics();

    expect(component.paidPricePlanForm.get('forbiddenCharacteristic')?.value).toEqual([{
      id: 'char-vcores',
      name: 'vCores',
      productSpecCharacteristicValue: [{ valueFrom: 1, valueTo: 3 }]
    }]);
    expect(component.rangeBounds).toEqual({ min: 0, max: 1000 });
    component.priceComponentForm.patchValue({ configOption: 'char-vcores' });
    expect(component.rangeBounds).toEqual({ min: 4, max: 386 });
  });

  it('should keep a characteristic allowed while it is used by a price component', () => {
    component.productOfferForm.patchValue({
      prodSpec: {
        productSpecCharacteristic: [
          { id: 'char-region', name: 'Region', productSpecCharacteristicValue: [{ value: 'EU' }] }
        ]
      }
    });
    component.paidPriceComponents = [{
      id: 'component-1',
      selectedCharacteristic: [{ id: 'char-region', name: 'Region' }]
    }];
    component.openPricePlanCharacteristicsModal();

    component.togglePricePlanCharacteristic(0);

    expect(component.pricePlanCharacteristicSelection[0].allowed).toBeTrue();
  });

  it('should treat boolean configuration profile values as switch values', () => {
    component.productOfferForm.patchValue({
      prodSpec: {
        productSpecCharacteristic: [
          {
            id: 'char-bool',
            name: 'Managed service',
            productSpecCharacteristicValue: [{ value: true }, { value: false }]
          }
        ]
      }
    });

    component.openConfigProfileModal();

    expect(component.isConfigProfileBoolean(0)).toBeTrue();
    expect(component.isConfigProfileRange(0)).toBeFalse();
    expect(component.getConfigProfileSelectedValue(0)).toBeFalse();
    expect(component.canSaveConfigProfile()).toBeTrue();

    component.toggleConfigProfileBoolean(0);

    expect(component.getConfigProfileSelectedValue(0)).toBeTrue();
    expect(component.canSaveConfigProfile()).toBeTrue();
  });

  it('should treat range configuration profile values as slider values', () => {
    component.productOfferForm.patchValue({
      prodSpec: {
        productSpecCharacteristic: [
          {
            id: 'char-range',
            name: 'Storage',
            productSpecCharacteristicValue: [{ valueFrom: 1, valueTo: 10, unitOfMeasure: 'GB' }]
          }
        ]
      }
    });

    component.openConfigProfileModal();

    expect(component.isConfigProfileRange(0)).toBeTrue();
    expect(component.isConfigProfileBoolean(0)).toBeFalse();
    expect(component.getConfigProfileRangeBounds(0)).toEqual({ min: 1, max: 10, unitOfMeasure: 'GB' });
    expect(component.getConfigProfileSelectedValue(0)).toBe(1);
    expect(component.canSaveConfigProfile()).toBeTrue();

    component.onConfigProfileRangeChange(0, { target: { value: '5' } } as unknown as Event);

    expect(component.getConfigProfileSelectedValue(0)).toBe(5);
    expect(component.getConfigProfileRangeDisplayValue(0)).toBe('5 GB');
  });

  for (const fieldId of ['pcMetric', 'tierMetric']) {
    it(`should keep the management link last in ${fieldId} and refresh metrics without resetting the price`, async () => {
      spyOn(component, 'ngOnInit').and.resolveTo();
      spyOnProperty(document, 'visibilityState').and.returnValue('visible');
      component.partyId = 'seller-1';
      component.showPriceComponentModal = true;
      if (fieldId === 'tierMetric') {
        component.pricePlanFormType = 'flex';
        component.productOfferForm.patchValue({ prodSpec: { productSpecCharacteristic: [{
          id: 'range', name: 'Storage', productSpecCharacteristicValue: [{ valueFrom: 1, valueTo: 10 }]
        }] } });
        component.priceComponentForm.patchValue({ configOption: 'range' });
        component.addTier();
      }
      const form = fieldId === 'tierMetric' ? component.tierForm : component.priceComponentForm;
      form.patchValue({ name: 'Usage charge', priceType: 'usage' });
      fixture.detectChanges();

      const trigger: HTMLElement = fixture.nativeElement.querySelector('#' + fieldId);
      trigger.click();
      const picker = trigger.closest('details')!;
      const link = picker.querySelector('a')!;
      expect(link.pathname + link.search).toBe('/my-offerings?section=usagespec');
      expect(link.target).toBe('_blank');
      expect(link.parentElement!.lastElementChild).toBe(link);
      expect(link.getBoundingClientRect().height).toBeGreaterThan(0);

      form.patchValue({ usageSpecId: 'spec-1', usageUnit: 'calls' });
      const prior = form.getRawValue();
      const getSpecs = spyOn(TestBed.inject(UsageServiceService), 'getUsageSpecsByStatus').and.resolveTo([
        { id: 'spec-1', name: 'Requests', specCharacteristic: [{ name: 'calls' }, { name: 'minutes' }] }
      ]);
      document.dispatchEvent(new Event('visibilitychange'));
      await fixture.whenStable();
      fixture.detectChanges();
      expect(getSpecs).toHaveBeenCalledOnceWith(['Launched'], 'seller-1');
      expect(form.getRawValue()).toEqual(prior);
      const choice = picker.querySelector<HTMLInputElement>('input[value="minutes"]')!;
      const optionText = choice.closest('label')!.querySelector('span')!;
      optionText.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
      await fixture.whenStable();
      expect(form.get('usageUnit')?.value).toBe('minutes');
      expect(form.dirty).toBeTrue();
      expect(picker.open).toBeFalse();
    });
  }

  it('should allow saving a flex price component without a configuration option', () => {
    component.pricePlanFormType = 'flex';
    component.openAddPriceComponentModal();

    component.priceComponentForm.patchValue({
      name: 'Base price',
      basePrice: 10,
      priceType: 'one time',
      configOption: ''
    });

    expect(component.selectedConfigOption).toBeNull();
    expect(component.canSavePriceComponent()).toBeTrue();
  });

  it('should store the recurring period selected for a recurring tier', () => {
    component.pricePlanFormType = 'flex';
    component.productOfferForm.patchValue({
      prodSpec: {
        productSpecCharacteristic: [
          {
            id: 'char-range',
            name: 'Storage',
            productSpecCharacteristicValue: [{ valueFrom: 1, valueTo: 10, unitOfMeasure: 'GB' }]
          }
        ]
      }
    });
    component.openAddPriceComponentModal();
    component.priceComponentForm.patchValue({ configOption: 'char-range' });
    component.onConfigOptionChange();

    component.addTier();
    component.tierForm.patchValue({
      min: 1,
      max: 10,
      price: 25,
      priceType: 'recurring',
      recurringPeriod: 'year'
    });
    component.saveTier();

    expect(component.flexTiers.length).toBe(1);
    expect(component.flexTiers[0].priceType).toBe('recurring');
    expect(component.flexTiers[0].recurringPeriod).toBe('year');
  });

  it('should expand flex range tiers into separate API price components', () => {
    component.productOfferForm.patchValue({
      prodSpec: {
        productSpecCharacteristic: [
          {
            id: 'char-range',
            name: 'Storage',
            description: 'Storage capacity',
            valueType: 'number',
            productSpecCharacteristicValue: [{ valueFrom: 1, valueTo: 20, unitOfMeasure: 'GB' }]
          }
        ]
      }
    });

    const apiComponents = (component as any).expandPriceComponentsForApi([
      {
        id: 'component-1',
        name: 'Storage',
        configOption: 'char-range',
        configOptionName: 'Storage',
        tiers: [
          { min: 1, max: 10, price: 25, priceType: 'recurring', recurringPeriod: 'month', name: 'Small storage' },
          { min: 11, max: 20, price: 40, priceType: 'recurring', recurringPeriod: 'year', name: 'Large storage' }
        ]
      }
    ]);

    expect(apiComponents.length).toBe(2);
    expect(apiComponents[0].name).toBe('Small storage');
    expect(apiComponents[0].price).toBe(25);
    expect(apiComponents[0].recurringPeriod).toBe('month');
    expect(apiComponents[0].tiers).toBeUndefined();
    expect(apiComponents[0].selectedCharacteristic[0]).toEqual(jasmine.objectContaining({
      id: 'char-range',
      name: 'Storage',
      description: 'Storage capacity',
      valueType: 'number'
    }));
    expect(apiComponents[0].selectedCharacteristic[0].productSpecCharacteristicValue).toEqual([{
      valueFrom: 1,
      valueTo: 10,
      isDefault: true,
      unitOfMeasure: 'GB'
    }]);
    expect(apiComponents[1].name).toBe('Large storage');
    expect(apiComponents[1].price).toBe(40);
    expect(apiComponents[1].recurringPeriod).toBe('year');
    expect(apiComponents[1].selectedCharacteristic[0].productSpecCharacteristicValue[0].valueFrom).toBe(11);
    expect(apiComponents[1].selectedCharacteristic[0].productSpecCharacteristicValue[0].valueTo).toBe(20);
  });

  it('should group API-loaded range price components into tiers for editing', () => {
    component.productOfferForm.patchValue({
      prodSpec: {
        productSpecCharacteristic: [
          {
            id: 'char-range',
            name: 'Storage',
            description: 'Storage capacity',
            valueType: 'number',
            productSpecCharacteristicValue: [{ valueFrom: 1, valueTo: 20, unitOfMeasure: 'GB' }]
          }
        ]
      }
    });
    const plan = {
      id: 'plan-flex',
      name: 'Flex plan',
      description: 'Flexible pricing',
      currency: 'EUR',
      paymentOnline: true,
      productProfile: { selectedValues: [] },
      priceComponents: [
        {
          id: 'tier-1',
          name: 'Small storage',
          price: 25,
          priceType: 'recurring',
          recurringPeriod: 'month',
          selectedCharacteristic: [{
            id: 'char-range',
            name: 'Storage',
            description: 'Storage capacity',
            valueType: 'number',
            productSpecCharacteristicValue: [{ valueFrom: 1, valueTo: 10, isDefault: true, unitOfMeasure: 'GB' }]
          }]
        },
        {
          id: 'tier-2',
          name: 'Large storage',
          price: 40,
          priceType: 'recurring',
          recurringPeriod: 'year',
          selectedCharacteristic: [{
            id: 'char-range',
            name: 'Storage',
            description: 'Storage capacity',
            valueType: 'number',
            productSpecCharacteristicValue: [{ valueFrom: 11, valueTo: 20, isDefault: true, unitOfMeasure: 'GB' }]
          }]
        }
      ]
    };
    component.productOfferForm.patchValue({ pricePlans: [plan] });

    component.startEditPaidPricePlan(plan);

    expect(component.pricePlanFormType).toBe('flex');
    expect(component.paidPriceComponents.length).toBe(1);
    expect(component.paidPriceComponents[0].configOption).toBe('char-range');
    expect(component.paidPriceComponents[0].tiers.length).toBe(2);
    expect(component.paidPriceComponents[0].tiers[0]).toEqual(jasmine.objectContaining({
      id: 'tier-1',
      min: 1,
      max: 10,
      price: 25,
      priceType: 'recurring',
      recurringPeriod: 'month'
    }));
    expect(component.paidPriceComponents[0].tiers[1]).toEqual(jasmine.objectContaining({
      id: 'tier-2',
      min: 11,
      max: 20,
      price: 40,
      priceType: 'recurring',
      recurringPeriod: 'year'
    }));

    component.editPriceComponent(component.paidPriceComponents[0], 0);

    expect(component.priceComponentForm.get('configOption')?.value).toBe('char-range');
    expect(component.selectedConfigOption?.id).toBe('char-range');
    expect(component.flexTiers.length).toBe(2);
  });

  it('should include non-range configuration option values in price component characteristics', () => {
    component.pricePlanFormType = 'flex';
    component.productOfferForm.patchValue({
      prodSpec: {
        productSpecCharacteristic: [
          {
            id: 'char-region',
            name: 'Region',
            description: 'Deployment region',
            valueType: 'string',
            productSpecCharacteristicValue: [{ value: 'EU' }, { value: 'US' }]
          }
        ]
      }
    });
    component.openAddPriceComponentModal();
    component.priceComponentForm.patchValue({
      name: 'EU price',
      basePrice: 15,
      priceType: 'one time',
      configOption: 'char-region',
      configValue: 'EU'
    });
    component.applyPriceComponentValidators();

    component.savePriceComponent();

    expect(component.paidPriceComponents.length).toBe(1);
    expect(component.paidPriceComponents[0].selectedCharacteristic).toEqual([
      jasmine.objectContaining({
        id: 'char-region',
        name: 'Region',
        description: 'Deployment region',
        valueType: 'string',
        productSpecCharacteristicValue: [{ value: 'EU' }]
      })
    ]);
  });

  it('should infer flex plan type when editing a saved plan without a configuration profile', () => {
    const plan = {
      id: 'plan-flex',
      name: 'Flex plan',
      description: 'Flexible pricing',
      currency: 'EUR',
      paymentOnline: true,
      productProfile: { selectedValues: [] },
      priceComponents: [
        {
          id: 'component-1',
          name: 'EU price',
          price: 15,
          priceType: 'one time',
          selectedCharacteristic: [
            {
              id: 'char-region',
              name: 'Region',
              productSpecCharacteristicValue: [{ value: 'EU' }]
            }
          ]
        }
      ]
    };
    component.productOfferForm.patchValue({ pricePlans: [plan] });

    component.startEditPaidPricePlan(plan);

    expect(component.pricePlanFormType).toBe('flex');
  });

  it('should infer flex plan type when editing a saved plan with multiple unconfigured components', () => {
    const plan = {
      id: 'plan-flex-multiple',
      name: 'Flex plan',
      description: 'Flexible pricing',
      currency: 'EUR',
      paymentOnline: true,
      productProfile: { selectedValues: [] },
      priceComponents: [
        {
          id: 'component-1',
          name: 'Setup fee',
          price: 15,
          priceType: 'one time'
        },
        {
          id: 'component-2',
          name: 'Monthly fee',
          price: 20,
          priceType: 'recurring',
          recurringPeriod: 'month'
        }
      ]
    };
    component.productOfferForm.patchValue({ pricePlans: [plan] });

    component.startEditPaidPricePlan(plan);

    expect(component.pricePlanFormType).toBe('flex');
  });

  it('should infer standard plan type when editing a saved plan with a configuration profile', () => {
    const plan = {
      id: 'plan-basic',
      name: 'Basic plan',
      description: 'Basic pricing',
      currency: 'EUR',
      paymentOnline: true,
      productProfile: {
        selectedValues: [
          { id: 'char-region', name: 'Region', selectedValue: 'EU' }
        ]
      },
      priceComponents: [
        {
          id: 'component-1',
          name: 'Base price',
          price: 15,
          priceType: 'one time'
        }
      ]
    };
    component.productOfferForm.patchValue({ pricePlans: [plan] });

    component.startEditPaidPricePlan(plan);

    expect(component.pricePlanFormType).toBe('standard');
  });

  it('should preselect configuration option and value when editing an API-loaded price component', () => {
    component.pricePlanFormType = 'flex';
    component.productOfferForm.patchValue({
      prodSpec: {
        productSpecCharacteristic: [
          {
            id: 'char-region',
            name: 'Region',
            productSpecCharacteristicValue: [{ value: 'EU' }, { value: 'US' }]
          }
        ]
      }
    });

    component.editPriceComponent({
      id: 'component-1',
      name: 'EU price',
      price: 15,
      priceType: 'one time',
      selectedCharacteristic: [
        {
          id: 'char-region',
          name: 'Region',
          productSpecCharacteristicValue: [{ value: 'EU' }]
        }
      ]
    }, 0);

    expect(component.priceComponentForm.get('configOption')?.value).toBe('char-region');
    expect(component.priceComponentForm.get('configValue')?.value).toBe('EU');
    expect(component.selectedConfigOption?.id).toBe('char-region');
    expect(component.showConfigValueField).toBeTrue();
  });

  it('should keep explicit configuration option fields when editing a local price component', () => {
    component.pricePlanFormType = 'flex';
    component.productOfferForm.patchValue({
      prodSpec: {
        productSpecCharacteristic: [
          {
            id: 'char-region',
            name: 'Region',
            productSpecCharacteristicValue: [{ value: 'EU' }, { value: 'US' }]
          }
        ]
      }
    });

    component.editPriceComponent({
      id: 'component-1',
      name: 'US price',
      price: 15,
      priceType: 'one time',
      configOption: 'char-region',
      configValue: 'US',
      selectedCharacteristic: [
        {
          id: 'char-region',
          name: 'Region',
          productSpecCharacteristicValue: [{ value: 'EU' }]
        }
      ]
    }, 0);

    expect(component.priceComponentForm.get('configOption')?.value).toBe('char-region');
    expect(component.priceComponentForm.get('configValue')?.value).toBe('US');
  });

  describe('preserving the loaded price plan structure', () => {
    for (const isBundle of [false, true]) {
      for (const section of ['generalInfo', 'procurementMode', 'pricePlans']) {
        it(`should retain isBundle=${isBundle} when saving ${section}`, async () => {
          const api = (component as any).api;
          spyOn(api, 'getOfferingPrice').and.resolveTo({
            id: 'plan-1',
            name: 'Existing plan',
            description: 'Existing description',
            lifecycleStatus: 'Active',
            isBundle,
            priceType: 'custom'
          });
          const priceUpdateSpy = spyOn(api, 'updateOfferingPrice').and.returnValue(of({ id: 'plan-1' }));
          const offerUpdateSpy = spyOn(api, 'updateProductOffering').and.returnValue(of({ id: 'offer-1' }));
          spyOn(component, 'goBack');
          component.formType = 'update';
          component.offer = {
            id: 'offer-1',
            name: 'Existing offer',
            productOfferingPrice: [{ id: 'plan-1', href: 'plan-1' }],
            productOfferingTerm: [{ name: 'procurement', description: 'manual' }]
          };

          await component.loadOfferData();
          component.productOfferForm.patchValue({ prodSpec: { id: 'prod-spec-1' } });
          (component as any).rememberSavedState();

          if (section === 'generalInfo') {
            component.generalInfoFormGroup.patchValue({ name: 'Updated offer' });
          } else if (section === 'procurementMode') {
            component.productOfferForm.get('procurementMode')?.patchValue({ mode: 'automatic' });
          } else {
            const plan = component.productOfferForm.get('pricePlans')?.value[0];
            component.startEditTailoredPricePlan(plan);
            component.tailoredPricePlanForm.patchValue({ name: 'Updated plan', description: 'Updated description' });
            component.saveTailoredPricePlan();
          }

          await (component as any).saveOffer(() => {});

          // Only a changed plan is stored again
          expect(priceUpdateSpy).toHaveBeenCalledTimes(section === 'pricePlans' ? 1 : 0);
          const pricePayload = priceUpdateSpy.calls.mostRecent()?.args[0] as any;
          if (section === 'pricePlans') {
            expect(pricePayload.isBundle).toBe(isBundle);
            expect(pricePayload.bundledPopRelationship).toEqual(isBundle ? [] : undefined);
          }
          // The offer itself is only PATCHed when its own data changed
          expect(offerUpdateSpy).toHaveBeenCalledTimes(section === 'pricePlans' ? 0 : 1);
          const offerPayload = offerUpdateSpy.calls.mostRecent()?.args[0] as any;
          if (section === 'generalInfo') {
            expect(offerPayload.name).toBe('Updated offer');
          } else if (section === 'procurementMode') {
            expect(offerPayload.productOfferingTerm).toContain(jasmine.objectContaining({
              name: 'procurement', description: 'automatic'
            }));
          } else {
            expect(pricePayload.name).toBe('Updated plan');
            expect(pricePayload.description).toBe('Updated description');
          }
        });
      }

    }
  });

  it('should persist inline-edited existing plans by updating and creating expanded tier components', async () => {
    component.productOfferForm.patchValue({
      prodSpec: {
        productSpecCharacteristic: [
          {
            id: 'char-range',
            name: 'Storage',
            productSpecCharacteristicValue: [{ valueFrom: 1, valueTo: 20, unitOfMeasure: 'GB' }]
          }
        ]
      }
    });
    const api = (component as any).api;
    const updateSpy = spyOn(api, 'updateOfferingPrice').and.callFake((_payload: any, id: string) =>
      of({ id, href: id, name: _payload?.name })
    );
    const postSpy = spyOn(api, 'postOfferingPrice').and.returnValue(
      of({ id: 'created-tier', href: 'created-tier', name: 'Large storage' })
    );

    component.productOfferForm.patchValue({ pricePlans: [
      {
        id: 'plan-1',
        name: 'Flex plan',
        description: 'Updated plan',
        isBundle: true,
        currency: 'EUR',
        lifecycleStatus: 'Active',
        productProfile: { selectedValues: [] },
        priceComponents: [
          {
            id: 'tier-group:char-range',
            name: 'Storage',
            configOption: 'char-range',
            configOptionName: 'Storage',
            tiers: [
              {
                id: 'tier-1',
                name: 'Small storage',
                min: 1,
                max: 10,
                price: 30,
                priceType: 'recurring',
                recurringPeriod: 'month'
              },
              {
                name: 'Large storage',
                min: 11,
                max: 20,
                price: 40,
                priceType: 'recurring',
                recurringPeriod: 'year'
              }
            ]
          }
        ]
      }
    ] });
    const refs = await (component as any).syncPricePlans();

    expect(refs).toEqual([{ id: 'plan-1', href: 'plan-1' }]);
    expect(postSpy).toHaveBeenCalledTimes(1);
    expect(updateSpy).toHaveBeenCalledTimes(2);
    expect(updateSpy.calls.argsFor(0)[1]).toBe('tier-1');
    expect(updateSpy.calls.argsFor(0)[0]).toEqual(jasmine.objectContaining({
      price: { unit: 'EUR', value: 30 },
      recurringChargePeriodType: 'month'
    }));
    expect(postSpy.calls.argsFor(0)[0]).toEqual(jasmine.objectContaining({
      price: { unit: 'EUR', value: 40 },
      recurringChargePeriodType: 'year'
    }));
    expect(updateSpy.calls.argsFor(1)[1]).toBe('plan-1');
    expect(updateSpy.calls.argsFor(1)[0]).toEqual(jasmine.objectContaining({
      name: 'Flex plan',
      description: 'Updated plan',
      bundledPopRelationship: [
        { id: 'tier-1', href: 'tier-1', name: 'Small storage' },
        { id: 'created-tier', href: 'created-tier', name: 'Large storage' }
      ]
    }));
  });

  it('should create a constraint price and reference it from the bundled price plan', async () => {
    const api = (component as any).api;
    const postSpy = spyOn(api, 'postOfferingPrice').and.returnValue(of({
      id: 'constraint-1',
      href: 'constraint-1',
      name: 'Forbidden characteristics'
    }));
    const plan = {
      name: 'Flex plan',
      description: 'Flexible pricing',
      lifecycleStatus: 'Active',
      forbiddenCharacteristic: [{ id: 'char-size', name: 'Size' }]
    };

    const constraintRef = await (component as any).persistPricePlanConstraint(plan);
    const payload = (component as any).createBundledPricePlan(plan, [], constraintRef);

    expect(postSpy).toHaveBeenCalledWith(jasmine.objectContaining({
      isBundle: false,
      priceType: 'constraint',
      prodSpecCharValueUse: [{ id: 'char-size', name: 'Size' }]
    }));
    expect(payload.popRelationship).toEqual([jasmine.objectContaining({
      id: 'constraint-1',
      relationshipType: 'constraint'
    })]);
    expect((payload as any).forbiddenCharacteristic).toBeUndefined();
  });

  it('should persist a range configuration profile when creating a price plan', async () => {
    const api = (component as any).api;
    const postSpy = spyOn(api, 'postOfferingPrice').and.returnValue(of({ id: 'plan-1' }));
    component.productOfferForm.patchValue({
      prodSpec: {
        productSpecCharacteristic: [{
          id: 'char-range',
          name: 'Storage',
          productSpecCharacteristicValue: [{ valueFrom: 0, valueTo: 100, unitOfMeasure: 'GB' }]
        }]
      }
    });

    component.productOfferForm.patchValue({ pricePlans: [{
      name: 'Standard plan',
      lifecycleStatus: 'Active',
      productProfile: {
        selectedValues: [{ id: 'char-range', name: 'Storage', selectedValue: 30 }]
      },
      priceComponents: []
    }] });
    await (component as any).syncPricePlans();

    expect(postSpy).toHaveBeenCalledWith(jasmine.objectContaining({
      prodSpecCharValueUse: [jasmine.objectContaining({
        id: 'char-range',
        name: 'Storage',
        productSpecCharacteristicValue: [{
          valueFrom: 0,
          valueTo: 100,
          unitOfMeasure: 'GB',
          value: 30,
          isDefault: true
        }]
      })]
    }));
  });

  it('should update the existing constraint price instead of creating another one', async () => {
    const api = (component as any).api;
    const updateSpy = spyOn(api, 'updateOfferingPrice').and.returnValue(of({
      id: 'constraint-1',
      href: 'constraint-1',
      name: 'Forbidden characteristics'
    }));

    const constraintRef = await (component as any).persistPricePlanConstraint({
      constraintPriceId: 'constraint-1',
      forbiddenCharacteristic: [{
        id: 'char-size',
        name: 'Size',
        productSpecCharacteristicValue: [{ value: 'XL' }]
      }]
    });

    expect(updateSpy).toHaveBeenCalledWith(jasmine.objectContaining({
      priceType: 'constraint',
      prodSpecCharValueUse: [{
        id: 'char-size',
        name: 'Size',
        productSpecCharacteristicValue: [{ value: 'XL' }]
      }]
    }), 'constraint-1');
    expect(constraintRef.id).toBe('constraint-1');
  });

  it('should resolve only discount prices from a component popRelationship', async () => {
    const api = (component as any).api;
    const getSpy = spyOn(api, 'getOfferingPrice').and.resolveTo({
      id: 'discount-1',
      priceType: 'discount',
      percentage: 20
    });

    const discount = await (component as any).getRelatedOfferingPriceByType({
      popRelationship: [
        { id: 'constraint-1', relationshipType: 'constraint' },
        { id: 'discount-1' }
      ]
    }, 'discount');

    expect(getSpy).toHaveBeenCalledTimes(1);
    expect(getSpy).toHaveBeenCalledWith('discount-1');
    expect(discount.percentage).toBe(20);
  });

  it('should patch existing normal POPs and create only newly added normal POPs', async () => {
    const api = (component as any).api;
    const updateSpy = spyOn(api, 'updateOfferingPrice').and.callFake((_payload: any, id: string) =>
      of({ id, href: id, name: _payload?.name })
    );
    const postSpy = spyOn(api, 'postOfferingPrice').and.returnValue(
      of({ id: 'created-component', href: 'created-component', name: 'New setup fee' })
    );

    component.productOfferForm.patchValue({ pricePlans: [
      {
        id: 'plan-1',
        name: 'Flex plan',
        description: 'Updated plan',
        isBundle: true,
        currency: 'EUR',
        lifecycleStatus: 'Active',
        productProfile: { selectedValues: [] },
        priceComponents: [
          {
            id: 'component-1',
            name: 'Monthly fee',
            description: 'Updated monthly fee',
            price: 30,
            priceType: 'recurring',
            recurringPeriod: 'month'
          },
          {
            name: 'New setup fee',
            price: 10,
            priceType: 'one time'
          }
        ]
      }
    ] });
    const refs = await (component as any).syncPricePlans();

    expect(refs).toEqual([{ id: 'plan-1', href: 'plan-1' }]);
    expect(postSpy).toHaveBeenCalledTimes(1);
    expect(updateSpy).toHaveBeenCalledTimes(2);
    expect(updateSpy.calls.argsFor(0)[1]).toBe('component-1');
    expect(updateSpy.calls.argsFor(0)[0]).toEqual(jasmine.objectContaining({
      name: 'Monthly fee',
      description: 'Updated monthly fee',
      price: { unit: 'EUR', value: 30 },
      recurringChargePeriodType: 'month'
    }));
    expect(postSpy.calls.argsFor(0)[0]).toEqual(jasmine.objectContaining({
      name: 'New setup fee',
      price: { unit: 'EUR', value: 10 }
    }));
    expect(updateSpy.calls.argsFor(1)[1]).toBe('plan-1');
    expect(updateSpy.calls.argsFor(1)[0]).toEqual(jasmine.objectContaining({
      bundledPopRelationship: [
        { id: 'component-1', href: 'component-1', name: 'Monthly fee' },
        { id: 'created-component', href: 'created-component', name: 'New setup fee' }
      ]
    }));
  });

  it('should preserve the tier POP id when editing an existing tier', () => {
    component.flexTiers = [{
      id: 'tier-1',
      min: 1,
      max: 10,
      price: 25,
      priceType: 'recurring',
      recurringPeriod: 'month',
      name: 'Small storage'
    }];

    component.editTier(0);
    component.tierForm.patchValue({ price: 30 });
    component.saveTier();

    expect(component.flexTiers[0]).toEqual(jasmine.objectContaining({
      id: 'tier-1',
      price: 30
    }));
  });

  it('should offer only quoted and online pricing for a new offer and require a selection', () => {
    component.currentStep = 3;
    expect(component.availablePriceTiers.map(tier => tier.id)).toEqual(['tailored', 'online']);
    expect(component.validateCurrentStep()).toBeFalse();
    expect(component.completedStep(3)).toBeFalse();
  });

  it('should preserve an existing offer without price plans when updating it', async () => {
    component.formType = 'update';
    component.offer = { productOfferingPrice: [] };
    await component.loadOfferData();
    component.currentStep = 3;
    expect(component.validateCurrentStep()).toBeTrue();
    expect(component.completedStep(3)).toBeTrue();
  });

  it('should not require a general info category filter when no generalInfo placement is configured', async () => {
    availableFilters.splice(
      0,
      availableFilters.length,
      {
        name: 'businessDomain',
        label: 'Business domain',
        source: 'categoryRoot',
        rootName: 'Business Domains'
      },
      {
        name: 'deploymentModel',
        label: 'Deployment model',
        source: 'categoryRoot',
        rootName: 'Deployment Models',
        offerFormPlacement: 'categorySection'
      }
    );
    const api = (component as any).api;
    const getDefaultCategoriesSpy = spyOn(api, 'getDefaultCategories');

    await component.loadGeneralInfoCategoryFilterOptions();

    expect(getDefaultCategoriesSpy).not.toHaveBeenCalled();
    expect(component.generalInfoCategoryFilter).toBeNull();
    expect(component.generalInfoCategoryFilterOptions).toEqual([]);

    component.currentStep = 0;
    component.productOfferForm.get('generalInfo')?.patchValue({ name: 'Offer name' });
    component.productOfferForm.patchValue({ prodSpec: { id: 'prod-spec-1' } });

    expect(component.validateCurrentStep()).toBeTrue();
  });

  it('should load the category root filter configured for the general info slot', async () => {
    availableFilters.splice(
      0,
      availableFilters.length,
      {
        name: 'derivedOnly',
        label: 'Derived only',
        source: 'configured',
        children: [{ name: 'derived-value' }]
      },
      {
        name: 'deploymentModel',
        label: 'Deployment model',
        source: 'categoryRoot',
        rootName: 'Deployment Models',
        offerFormPlacement: 'categorySection'
      },
      {
        name: 'businessDomain',
        label: 'Business domain',
        source: 'categoryRoot',
        rootName: 'Business Domains',
        offerFormPlacement: 'generalInfo'
      }
    );

    const api = (component as any).api;
    spyOn(api, 'getDefaultCategories').and.returnValue(Promise.resolve([
      { id: 'business-domain-root', name: 'Business Domains' }
    ]));
    spyOn(api, 'getCategoriesByParentId').and.returnValue(Promise.resolve([
      { id: 'health', name: 'Health' }
    ]));

    await component.loadGeneralInfoCategoryFilterOptions();

    expect(component.generalInfoCategoryFilterLabel).toBe('Business domain');
    expect(component.generalInfoCategoryFilterOptions).toEqual([{ id: 'health', name: 'Health' }]);
  });

  it('should use default catalog categories directly when primary categories mode is catalogFirstLevel', async () => {
    searchCategoriesConfig.primaryCategoriesMode = 'catalogFirstLevel';
    const categories = [
      { id: 'cat-1', name: 'Category 1' },
      { id: 'cat-2', name: 'Category 2' }
    ];
    const api = (component as any).api;
    spyOn(api, 'getDefaultCategories').and.returnValue(Promise.resolve(categories));
    const getCategoriesByParentIdSpy = spyOn(api, 'getCategoriesByParentId');

    await component.loadCategories();

    expect(component.availableRootCategories).toEqual(categories);
    expect(getCategoriesByParentIdSpy).not.toHaveBeenCalled();
  });

  it('should use the configured primary root when primary categories mode is rooted', async () => {
    searchCategoriesConfig.primaryCategoriesMode = 'rooted';
    searchCategoriesConfig.primaryRootName = 'Service Categories';
    const api = (component as any).api;
    spyOn(api, 'getDefaultCategories').and.returnValue(Promise.resolve([
      { id: 'root-1', name: 'Service Categories' },
      { id: 'root-2', name: 'Other Root' }
    ]));
    spyOn(api, 'getCategoriesByParentId').and.returnValue(Promise.resolve([
      { id: 'compute', name: 'Compute' }
    ]));

    await component.loadCategories();

    expect(api.getCategoriesByParentId).toHaveBeenCalledOnceWith('root-1');
    expect(component.availableRootCategories).toEqual([{ id: 'compute', name: 'Compute' }]);
  });

  for (const editSource of ['unchanged', 'form']) {
    it(`should patch only the first license and procurement terms, ignoring case (${editSource})`, async () => {
      const api = (component as any).api;
      const updateSpy = spyOn(api, 'updateProductOffering').and.returnValue(of({ id: 'offer-1' }));
      spyOn(component, 'goBack');
      const firstLicense = { name: 'LiCeNsE', description: 'First license', duration: { amount: 12, units: 'month' } };
      const firstProcurement = { name: 'Procurement', description: 'automatic' };
      const unrelatedTerms = [
        { name: 'Other', description: 'Keep first unrelated term', extra: true },
        { name: 'Other', description: 'Keep second unrelated term' },
        { name: 'LicenseAgreement', description: 'Keep similar name' }
      ];
      const originalTerms = [
        unrelatedTerms[0],
        firstLicense,
        firstProcurement,
        { name: 'license', description: 'Second license' },
        unrelatedTerms[1],
        { name: 'PROCUREMENT', description: 'manual' },
        { name: 'LICENSE', description: 'Third license' },
        { name: 'procurement', description: 'payment-automatic' },
        unrelatedTerms[2]
      ];
      component.formType = 'update';
      component.offer = { id: 'offer-1', productOfferingPrice: [], productOfferingTerm: originalTerms };

      await component.loadOfferData();

      expect(component.productOfferForm.get('license')?.value.description).toBe('First license');
      expect(component.productOfferForm.get('procurementMode')?.value.mode).toBe('automatic');

      const licenseDescription = editSource === 'unchanged' ? 'First license' : 'Updated license';
      const procurementMode = editSource === 'unchanged' ? 'automatic' : 'manual';
      if (editSource === 'form') {
        component.productOfferForm.get('license')?.patchValue({ description: licenseDescription });
        component.productOfferForm.get('procurementMode')?.patchValue({ mode: procurementMode });
      }
      component.generalInfoFormGroup.patchValue({ name: 'Offer' });
      component.productOfferForm.patchValue({ prodSpec: { id: 'prod-spec-1' } });

      await (component as any).saveOffer(() => {});

      expect(updateSpy).toHaveBeenCalledTimes(1);
      const terms = (updateSpy.calls.mostRecent().args[0] as any).productOfferingTerm;
      expect(terms).toEqual([
        unrelatedTerms[0],
        { ...firstLicense, description: licenseDescription },
        { ...firstProcurement, description: procurementMode },
        unrelatedTerms[1],
        unrelatedTerms[2]
      ]);
      expect(component.offer.productOfferingTerm).toBe(originalTerms);
      expect(originalTerms.length).toBe(9);
      expect(firstLicense.description).toBe('First license');
      expect(firstProcurement.description).toBe('automatic');
    });
  }

  it('should add one license and procurement term when neither exists', async () => {
    const api = (component as any).api;
    const updateSpy = spyOn(api, 'updateProductOffering').and.returnValue(of({ id: 'offer-1' }));
    spyOn(component, 'goBack');
    const unrelated = { name: 'Other', description: 'Keep me' };
    component.formType = 'update';
    component.offer = { id: 'offer-1', productOfferingPrice: [], productOfferingTerm: [unrelated] };
    component.generalInfoFormGroup.patchValue({ name: 'Offer' });
    component.productOfferForm.patchValue({ prodSpec: { id: 'prod-spec-1' } });
    component.productOfferForm.get('license')?.patchValue({ description: 'New license' });
    component.productOfferForm.get('procurementMode')?.patchValue({ mode: 'manual' });

    await (component as any).saveOffer(() => {});

    const terms = (updateSpy.calls.mostRecent().args[0] as any).productOfferingTerm;
    expect(terms).toEqual([
      { name: 'License', description: 'New license' },
      unrelated,
      { name: 'procurement', description: 'manual' }
    ]);
  });

  it('should preserve existing terms files and upload new ones when updating an offer', async () => {
    const attachmentService = TestBed.inject(AttachmentServiceService);
    const uploadSpy = spyOn(attachmentService, 'uploadFile').and.returnValue(of({ content: 'https://files.example/new-terms.pdf' }));
    const api = (component as any).api;
    const updateSpy = spyOn(api, 'updateProductOffering').and.returnValue(of({ id: 'offer-1' }));
    component.formType = 'update';
    component.offer = {
      id: 'offer-1',
      validFor: { startDateTime: '2026-01-01T00:00:00.000Z' },
      productOfferingPrice: [],
      productOfferingTerm: [
        { name: 'license', description: 'Old license' },
        { name: 'terms-file', description: 'https://files.example/existing-terms.pdf' },
        { name: 'procurement', description: 'manual' }
      ]
    };
    component.productOfferForm.get('generalInfo')?.patchValue({
      name: 'Updated offer',
      version: '1.0',
      status: 'Active'
    });
    component.productOfferForm.patchValue({ prodSpec: { id: 'prod-spec-1' } });
    component.productOfferForm.get('license')?.patchValue({ description: 'Updated license' });
    component.tcAttachments = [
      { name: 'existing-terms.pdf', url: 'https://files.example/existing-terms.pdf' } as any,
      { name: 'new-terms.pdf', file: new File(['terms'], 'new-terms.pdf', { type: 'application/pdf' }) } as any
    ];

    await (component as any).saveOffer(() => {});

    expect(uploadSpy).toHaveBeenCalledTimes(1);
    const offerPayload = updateSpy.calls.mostRecent().args[0] as any;
    const termsFileTerms = offerPayload.productOfferingTerm.filter((term: any) => term.name === 'terms-file');
    expect(termsFileTerms).toEqual([
      { name: 'terms-file', description: 'https://files.example/existing-terms.pdf' },
      { name: 'terms-file', description: 'https://files.example/new-terms.pdf' }
    ]);
    const licenseTerm = offerPayload.productOfferingTerm.find((term: any) => String(term?.name || '').toLowerCase() === 'license');
    expect(licenseTerm).toEqual(jasmine.objectContaining({ description: 'Updated license' }));
  });

  it('should not submit an incomplete offer', () => {
    const saveSpy = spyOn(component as any, 'saveOffer');
    const publishRequestedSpy = spyOn(component.publishRequested, 'emit');
    component.currentStep = 4;

    component.submitForm();

    expect(saveSpy).not.toHaveBeenCalled();
    expect(publishRequestedSpy).not.toHaveBeenCalled();
    expect(component.currentStep).toBe(0);
  });

  it('should preview a complete offer and save it only from the preview', async () => {
    const createSpy = spyOn(component as any, 'saveOffer');
    const publishRequestedSpy = spyOn(component.publishRequested, 'emit');
    component.generalInfoCategoryFilter = {
      name: 'businessDomain',
      label: 'Business domain',
      source: 'categoryRoot',
      rootName: 'Business Domains',
      offerFormPlacement: 'generalInfo'
    };
    component.productOfferForm.get('generalInfo')?.patchValue({ name: 'Offer name' });
    component.productOfferForm.patchValue({ prodSpec: { id: 'prod-spec-1' } });
    component.selectedGeneralInfoCategoryFilterOptionId = 'filter-option-1';
    component.selectedRootCategoryId = 'category-1';
    component.selectPriceTier('tailored');
    component.productOfferForm.patchValue({ pricePlans: [{ id: 'plan-1', priceType: 'custom' }] });

    component.submitForm();

    expect(publishRequestedSpy).toHaveBeenCalledOnceWith(jasmine.objectContaining({
      name: 'Offer name',
      productSpecification: { id: 'prod-spec-1' }
    }));
    expect(createSpy).not.toHaveBeenCalled();

    await component.saveFromPreview(false);

    expect(createSpy).toHaveBeenCalledTimes(1);
  });

  describe('customer-specific (ad-hoc) offers', () => {
    const sourceOffer = {
      id: 'urn:offer:source',
      name: 'Source offer',
      version: '1.2',
      description: 'Source description',
      lifecycleStatus: 'Launched',
      category: [{ id: 'cat-1', name: 'Category 1' }],
      productSpecification: { id: 'prod-spec-1', name: 'Spec 1' },
      productOfferingPrice: [{ id: 'urn:pop:source-plan' }],
      productOfferingTerm: [
        { name: 'License', description: 'Source license' },
        { name: 'procurement', description: 'automatic' }
      ]
    };

    beforeEach(() => {
      component.formType = 'custom';
      component.offer = sourceOffer;
      component.partyId = 'urn:organization:seller';
      component.customerPartyId = 'urn:organization:buyer';
    });

    it('should only show the party info, price plans and procurement steps', async () => {
      const api = (component as any).api;
      spyOn(api, 'getProductSpecification').and.returnValue(Promise.resolve({ id: 'prod-spec-1', name: 'Spec 1' }));
      const getPriceSpy = spyOn(api, 'getOfferingPrice');

      await component.ngOnInit();

      expect(component.steps).toEqual([
        'CREATE_OFFER._step_party_info',
        'CREATE_OFFER._step_price_plans',
        'CREATE_OFFER._step_procurement_mode'
      ]);
      expect(component.isOfferStep('party')).toBeTrue();
      expect(component.productOfferForm.get('partyInfo')).toBeTruthy();
      expect(component.loadingData).toBeFalse();
      // General info, spec, categories and terms are inherited from the source offer...
      expect(component.productOfferForm.get('generalInfo')?.value.name).toBe('Source offer');
      expect(component.productOfferForm.get('prodSpec')?.value).toEqual({ id: 'prod-spec-1', name: 'Spec 1' });
      expect(component.productOfferForm.get('license')?.value.description).toBe('Source license');
      expect(component.productOfferForm.get('procurementMode')?.value.mode).toBe('automatic');
      // ...but the pricing starts empty
      expect(getPriceSpy).not.toHaveBeenCalled();
      expect(component.productOfferForm.get('pricePlans')?.value).toEqual([]);
      expect(component.selectedPriceTier).toBe('');
    });

    it('should not offer the tailored price tier', () => {
      expect(component.availablePriceTiers.map(tier => tier.id)).toEqual(['online']);
    });

    it('should require a customer before leaving the party info step', async () => {
      const api = (component as any).api;
      spyOn(api, 'getProductSpecification').and.returnValue(Promise.resolve({ id: 'prod-spec-1' }));
      await component.ngOnInit();

      expect(component.validateCurrentStep()).toBeFalse();

      component.productOfferForm.patchValue({ partyInfo: { id: 'urn:organization:buyer', tradingName: 'Buyer Inc' } });

      expect(component.validateCurrentStep()).toBeTrue();
      component.saveAndContinue();
      expect(component.currentStep).toBe(1);
    });

    it('should create the offer directly on finish, without the publish preview', async () => {
      const api = (component as any).api;
      spyOn(api, 'getProductSpecification').and.returnValue(Promise.resolve({ id: 'prod-spec-1' }));
      await component.ngOnInit();
      const createSpy = spyOn(component as any, 'saveCustomOffer');
      const publishRequestedSpy = spyOn(component.publishRequested, 'emit');
      component.productOfferForm.patchValue({ partyInfo: { id: 'urn:organization:buyer', tradingName: 'Buyer Inc' } });
      component.selectPriceTier('online');
      component.productOfferForm.patchValue({ pricePlans: [{ id: 'plan-1', paymentOnline: true }] });

      component.submitForm();

      expect(publishRequestedSpy).not.toHaveBeenCalled();
      expect(createSpy).toHaveBeenCalledTimes(1);
    });

    it('should create a non-sellable offer for the selected customer outside any catalogue', async () => {
      const api = (component as any).api;
      spyOn(api, 'getProductSpecification').and.returnValue(Promise.resolve({ id: 'prod-spec-1', href: 'prod-spec-1' }));
      await component.ngOnInit();
      const postSpy = spyOn(api, 'postProductOffering').and.returnValue(of({ id: 'urn:offer:custom' }));
      spyOn(api, 'updateOfferingPrice').and.returnValue(of({ id: 'urn:pop:new-plan' }));
      const goBackSpy = spyOn(component, 'goBack');
      component.productOfferForm.patchValue({
        partyInfo: { id: 'urn:organization:buyer', tradingName: 'Buyer Inc' },
        pricePlans: [{ id: 'urn:pop:new-plan' }]
      });

      await (component as any).saveCustomOffer();

      expect(postSpy).toHaveBeenCalledTimes(1);
      const [offer, catalogueId] = postSpy.calls.mostRecent().args as [any, any];
      expect(catalogueId).toBeNull();
      expect(offer).toEqual(jasmine.objectContaining({
        name: 'Source offer - Buyer Inc',
        version: '1.2',
        lifecycleStatus: 'Active',
        isSellable: false,
        category: [{ id: 'cat-1', href: 'cat-1' }],
        productSpecification: { id: 'prod-spec-1', href: 'prod-spec-1' },
        productOfferingPrice: [{ id: 'urn:pop:new-plan', href: 'urn:pop:new-plan' }],
        relatedParty: [{ role: environment.BUYER_ROLE, href: 'urn:organization:buyer', id: 'urn:organization:buyer' }]
      }));
      expect(offer.productOfferingTerm).toEqual(jasmine.arrayContaining([
        { name: 'License', description: 'Source license' },
        { name: 'procurement', description: 'automatic' }
      ]));
      expect(goBackSpy).toHaveBeenCalled();
    });
  });

  describe('step by step saving', () => {
    let api: any;
    let eventMessage: any;
    let originalLaunchValidation: boolean;
    const settle = () => new Promise(resolve => setTimeout(resolve));

    beforeEach(() => {
      api = (component as any).api;
      eventMessage = (component as any).eventMessage;
      component.autoCatalogue = { id: 'catalogue-1' };
      originalLaunchValidation = environment.LAUNCH_VALIDATION_ENABLED;
      environment.LAUNCH_VALIDATION_ENABLED = false;
    });

    afterEach(() => {
      environment.LAUNCH_VALIDATION_ENABLED = originalLaunchValidation;
    });

    function fillGeneralInfo(): void {
      component.productOfferForm.get('generalInfo')?.patchValue({ name: 'Offer name', version: '1.0' });
      component.productOfferForm.patchValue({ prodSpec: { id: 'prod-spec-1' } });
    }

    function fillRest(): void {
      component.selectedRootCategoryId = 'cat-1';
      component.productOfferForm.patchValue({ category: [{ id: 'cat-1' }] });
      // A quoted plan that is already stored, so it is not saved again.
      const plan = { id: 'urn:ngsi-ld:product-offering-price:plan-1', name: 'Quote', priceType: 'custom', isBundle: false, priceComponents: [] };
      component.selectedPriceTier = 'tailored';
      component.productOfferForm.patchValue({ pricePlans: [plan] });
      (component as any).rememberSavedPlan(plan);
    }

    /** An offer created earlier in this session. */
    function persisted(extra: any = {}): void {
      fillGeneralInfo();
      component.createdOfferId = 'offer-1';
      (component as any).savedOffer = { id: 'offer-1', lifecycleStatus: 'Active', productOfferingTerm: [], ...extra };
      (component as any).rememberSavedState();
    }

    function echoPatch(): jasmine.Spy {
      return spyOn(api, 'updateProductOffering').and.callFake((body: any) =>
        of({ id: 'offer-1', lifecycleStatus: 'Active', ...body }));
    }

    it('should create the offer when saving general info and patch it on later steps', async () => {
      const post = spyOn(api, 'postProductOffering').and.callFake((body: any) => of({ ...body, id: 'offer-1' }));
      const patch = echoPatch();
      const stats = spyOn(eventMessage, 'emitProviderStatsTransition');
      fillGeneralInfo();
      expect(component.stepRequiresSave()).toBeTrue();

      component.saveAndContinue();
      await settle();

      expect(post).toHaveBeenCalledTimes(1);
      const [created, catalogueId] = post.calls.mostRecent().args as [any, any];
      expect(catalogueId).toBe('catalogue-1');
      expect(created).toEqual(jasmine.objectContaining({
        name: 'Offer name', lifecycleStatus: 'Active', productSpecification: { id: 'prod-spec-1', href: 'prod-spec-1' }
      }));
      expect(stats).toHaveBeenCalledOnceWith({ entity: 'productOffering', previousLifecycleStatus: null, nextLifecycleStatus: 'Active' });
      expect(component.offerId).toBe('offer-1');
      expect(component.identityLocked).toBeTrue();
      expect(component.currentStep).toBe(1);

      component.selectedRootCategoryId = 'cat-1';
      component.productOfferForm.patchValue({ category: [{ id: 'cat-1' }, { id: 'cat-1' }] });
      component.saveAndContinue();
      await settle();

      expect(patch).toHaveBeenCalledTimes(1);
      const [body, offerId] = patch.calls.mostRecent().args as [any, any];
      expect(offerId).toBe('offer-1');
      expect(body.category).toEqual([{ id: 'cat-1', href: 'cat-1' }]);
      for (const field of ['id', 'href', 'lastUpdate', 'relatedParty', 'lifecycleStatus', 'productSpecification', 'validFor']) {
        expect(body[field]).withContext(field).toBeUndefined();
      }
      expect(component.currentStep).toBe(2);

      // Nothing changed on the terms step: no request
      component.saveAndContinue();
      await settle();
      expect(patch).toHaveBeenCalledTimes(1);
      expect(component.currentStep).toBe(3);
    });

    it('should store each price plan once and only update the plans that changed', async () => {
      persisted();
      const patch = echoPatch();
      let created = 0;
      const postPrice = spyOn(api, 'postOfferingPrice').and.callFake(() => of({ id: `price-${++created}` }));
      const updatePrice = spyOn(api, 'updateOfferingPrice').and.callFake((_body: any, id: string) => of({ id }));
      component.productOfferForm.patchValue({
        pricePlans: [{ id: 'temp-id:1', name: 'Tailored', priceType: 'custom', lifecycleStatus: 'Active', priceComponents: [] }]
      });

      await (component as any).saveOffer(() => {});

      expect(postPrice).toHaveBeenCalledTimes(1);
      expect(component.productOfferForm.get('pricePlans')?.value[0].id).toBe('price-1');
      expect((patch.calls.mostRecent().args[0] as any).productOfferingPrice).toEqual([{ id: 'price-1', href: 'price-1' }]);

      await (component as any).saveOffer(() => {});
      expect(postPrice).toHaveBeenCalledTimes(1);
      expect(updatePrice).not.toHaveBeenCalled();
      expect(patch).toHaveBeenCalledTimes(1);

      const plan = component.productOfferForm.get('pricePlans')?.value[0];
      component.startEditTailoredPricePlan(plan);
      component.tailoredPricePlanForm.patchValue({ description: 'Changed' });
      component.saveTailoredPricePlan();
      await (component as any).saveOffer(() => {});

      expect(postPrice).toHaveBeenCalledTimes(1);
      expect(updatePrice).toHaveBeenCalledOnceWith(jasmine.objectContaining({ description: 'Changed' }), 'price-1');
      expect(patch).toHaveBeenCalledTimes(1);
    });

    it('should link the components added to a plan after it was first saved', async () => {
      persisted();
      echoPatch();
      let created = 0;
      const postPrice = spyOn(api, 'postOfferingPrice').and.callFake((body: any) =>
        of({ id: `price-${++created}`, name: body.name }));
      const updatePrice = spyOn(api, 'updateOfferingPrice').and.callFake((body: any, id: string) =>
        of({ id, name: body.name }));
      // A paid plan as savePaidPricePlan adds it: no isBundle field
      component.productOfferForm.patchValue({ pricePlans: [{
        id: 'temp-id:1', name: 'Paid', description: 'Plan', currency: 'EUR', priceType: 'one time',
        paymentOnline: true, lifecycleStatus: 'Active', planSubType: 'flex',
        productProfile: { selectedValues: [] }, forbiddenCharacteristic: [],
        priceComponents: [{ id: 'temp-id:c1', name: 'Setup', price: 10, priceType: 'one time' }]
      }] });

      await (component as any).saveOffer(() => {});

      expect(postPrice.calls.argsFor(1)[0]).toEqual(jasmine.objectContaining({
        isBundle: true, bundledPopRelationship: [{ id: 'price-1', href: 'price-1', name: 'Setup' }]
      }));
      const stored = component.productOfferForm.get('pricePlans')?.value[0];
      expect(stored.isBundle).toBeTrue();

      // Edit the plan and add a second component, as savePaidPricePlan does
      component.productOfferForm.patchValue({ pricePlans: [{
        ...stored,
        priceComponents: [...stored.priceComponents, { id: 'temp-id:c2', name: 'Monthly', price: 5, priceType: 'recurring', recurringPeriod: 'month' }]
      }] });
      await (component as any).saveOffer(() => {});

      expect(postPrice).toHaveBeenCalledTimes(3);
      expect(updatePrice).toHaveBeenCalledOnceWith(jasmine.objectContaining({
        isBundle: true,
        bundledPopRelationship: [
          { id: 'price-1', href: 'price-1', name: 'Setup' },
          { id: 'price-3', href: 'price-3', name: 'Monthly' }
        ]
      }), 'price-2');
    });

    it('should link the components of a plan without isBundle when it is updated', async () => {
      const updatePrice = spyOn(api, 'updateOfferingPrice').and.callFake((_body: any, id: string) => of({ id }));

      await (component as any).updateCurrentFormPricePlan(
        { id: 'plan-1', name: 'Paid', paymentOnline: true },
        [{ id: 'comp-1', href: 'comp-1', name: 'Fee' }],
        []
      );

      expect(updatePrice).toHaveBeenCalledOnceWith(jasmine.objectContaining({
        isBundle: true, bundledPopRelationship: [{ id: 'comp-1', href: 'comp-1', name: 'Fee' }]
      }), 'plan-1');
    });

    it('should not store an untouched plan again after opening and saving it in the plan form', async () => {
      persisted();
      echoPatch();
      let created = 0;
      const postPrice = spyOn(api, 'postOfferingPrice').and.callFake((body: any) => of({ id: `price-${++created}`, name: body.name }));
      const updatePrice = spyOn(api, 'updateOfferingPrice').and.callFake((body: any, id: string) => of({ id, name: body.name }));
      component.productOfferForm.patchValue({ pricePlans: [{
        id: 'temp-id:1', name: 'Paid', description: 'Plan', currency: 'EUR', priceType: 'one time',
        paymentOnline: true, lifecycleStatus: 'Active', planSubType: 'flex',
        productProfile: { selectedValues: [] }, forbiddenCharacteristic: [],
        priceComponents: [{ id: 'temp-id:c1', name: 'Setup', price: 10, priceType: 'one time',
          discountValue: 5, discountUnit: 'percentage', discountDuration: 1, discountDurationUnit: 'month' }]
      }] });
      await (component as any).saveOffer(() => {});
      const createdCalls = postPrice.calls.count();

      // Open the stored plan in the plan form and save it without changes
      component.startEditPaidPricePlan(component.productOfferForm.get('pricePlans')?.value[0]);
      component.savePaidPricePlan();
      await (component as any).saveOffer(() => {});
      expect(postPrice.calls.count()).toBe(createdCalls);
      expect(updatePrice).not.toHaveBeenCalled();

      // Add a component: only the new one is created and the plan updated
      component.startEditPaidPricePlan(component.productOfferForm.get('pricePlans')?.value[0]);
      component.paidPriceComponents = [...component.paidPriceComponents, { id: 'temp-id:c2', name: 'Monthly', price: 5, priceType: 'one time' }];
      component.savePaidPricePlan();
      await (component as any).saveOffer(() => {});

      expect(postPrice.calls.count()).toBe(createdCalls + 1);
      expect(updatePrice).toHaveBeenCalledTimes(1);
      expect(updatePrice.calls.mostRecent().args[1]).toBe('price-3');
    });

    it('should not update the unchanged components of a changed plan', async () => {
      const component1 = {
        id: 'comp-1', name: 'Fee', price: 10, priceType: 'one time',
        discountValue: 5, discountUnit: 'percentage', discountDuration: 1, discountDurationUnit: 'month'
      };
      const plan = { id: 'plan-1', name: 'Plan', isBundle: true, currency: 'EUR', paymentOnline: true, priceComponents: [component1] };
      component.productOfferForm.patchValue({ pricePlans: [plan] });
      (component as any).rememberSavedState();
      const postPrice = spyOn(api, 'postOfferingPrice');
      const updatePrice = spyOn(api, 'updateOfferingPrice').and.callFake((_body: any, id: string) => of({ id }));
      component.productOfferForm.patchValue({ pricePlans: [{ ...plan, name: 'Renamed' }] });

      await (component as any).syncPricePlans();

      // Updating the component would create a new discount
      expect(postPrice).not.toHaveBeenCalled();
      expect(updatePrice).toHaveBeenCalledOnceWith(jasmine.objectContaining({
        name: 'Renamed', bundledPopRelationship: [{ id: 'comp-1', href: 'comp-1', name: 'Fee' }]
      }), 'plan-1');
    });

    it('should keep the ids of the plans stored before a failure, so a retry does not store them again', async () => {
      fillGeneralInfo();
      const postPrice = spyOn(api, 'postOfferingPrice').and.returnValues(
        of({ id: 'price-1' }), throwError(() => ({ status: 500 })), of({ id: 'price-2' })
      );
      const postOffer = spyOn(api, 'postProductOffering').and.callFake((body: any) => of({ ...body, id: 'offer-1' }));
      component.productOfferForm.patchValue({
        pricePlans: [
          { id: 'temp-id:1', name: 'First', priceType: 'custom', priceComponents: [] },
          { id: 'temp-id:2', name: 'Second', priceType: 'custom', priceComponents: [] }
        ]
      });

      await (component as any).saveOffer(() => {});
      expect(component.showError).toBeTrue();
      expect(postOffer).not.toHaveBeenCalled();
      expect(component.productOfferForm.get('pricePlans')?.value.map((plan: any) => plan.id)).toEqual(['price-1', 'temp-id:2']);

      await (component as any).saveOffer(() => {});
      expect(postPrice).toHaveBeenCalledTimes(3);
      expect((postOffer.calls.mostRecent().args[0] as any).productOfferingPrice).toEqual([
        { id: 'price-1', href: 'price-1' }, { id: 'price-2', href: 'price-2' }
      ]);
    });

    it('should only reach steps already reached from the stepper while creating, without saving', () => {
      const post = spyOn(api, 'postProductOffering');
      fillGeneralInfo();
      fillRest();

      expect(component.canNavigate(1)).toBeFalse();
      component.handleStepClick(2);
      expect(component.currentStep).toBe(0);
      expect(post).not.toHaveBeenCalled();

      component.highestStep = 2;
      component.handleStepClick(2);
      expect(component.currentStep).toBe(2);
      expect(post).not.toHaveBeenCalled();
    });

    it('should let the stepper jump to any valid step in edit mode, without saving', () => {
      const patch = spyOn(api, 'updateProductOffering');
      component.formType = 'update';
      component.offer = { id: 'offer-1', productOfferingTerm: [] };
      fillGeneralInfo();
      fillRest();

      component.handleStepClick(3);

      expect(component.currentStep).toBe(3);
      expect(patch).not.toHaveBeenCalled();
    });

    it('should leave without asking once everything has been saved', () => {
      persisted();
      const goBack = spyOn(component, 'goBack');

      component.onBackClick();

      expect(component.showLeaveModal).toBeFalse();
      expect(goBack).toHaveBeenCalled();
    });

    it('should ask before leaving with unsaved changes and patch the offer when saving', async () => {
      persisted();
      const patch = echoPatch();
      const toast = spyOn(eventMessage, 'emitSpecCreated');
      const goBack = spyOn(component, 'goBack');
      component.productOfferForm.get('generalInfo')?.patchValue({ name: 'Renamed' });

      component.onBackClick();
      expect(component.showLeaveModal).toBeTrue();
      component.confirmLeave();
      await settle();

      expect(patch).toHaveBeenCalledOnceWith(jasmine.objectContaining({ name: 'Renamed' }), 'offer-1');
      expect(toast).toHaveBeenCalledWith('CREATE_OFFER._draft_saved');
      expect(goBack).toHaveBeenCalled();
    });

    it('should ignore product specification and catalog changes once the offer is stored', async () => {
      persisted();
      component.selectedProdSpecId = 'prod-spec-1';
      component.selectedCatalogId = 'catalogue-1';
      const specSelect = { value: 'prod-spec-2' } as HTMLSelectElement;
      const catalogSelect = { value: 'catalogue-2' } as HTMLSelectElement;

      await component.onProdSpecChange({ target: specSelect } as any);
      component.onCatalogChange({ target: catalogSelect } as any);

      expect(specSelect.value).toBe('prod-spec-1');
      expect(catalogSelect.value).toBe('catalogue-1');
      expect(component.productOfferForm.get('prodSpec')?.value.id).toBe('prod-spec-1');
      expect(component.showProdSpecChangeModal).toBeFalse();
    });

    it('should warn that the product specification cannot change before the first save, and lock it after', () => {
      fixture.detectChanges();
      component.loadingProdSpecs = false;
      fixture.detectChanges();
      const root: HTMLElement = fixture.nativeElement;
      expect(root.querySelector('[data-cy="productSpecLockNote"]')).not.toBeNull();
      expect(root.querySelector('[data-cy="productSpecUpdateLocked"]')).toBeNull();

      component.createdOfferId = 'offer-1';
      fixture.detectChanges();

      expect(root.querySelector('[data-cy="productSpecLockNote"]')).toBeNull();
      expect(root.querySelector('[data-cy="productSpecUpdateLocked"]')).not.toBeNull();
      expect((root.querySelector('#prodSpecSelect') as HTMLSelectElement).disabled).toBeTrue();
    });

    describe('final preview', () => {
      it('should open the preview and allow publishing a complete offer when launch validation is off', async () => {
        persisted();
        fillRest();
        const check = spyOn(api, 'checkOfferingLaunch');
        const preview = spyOn(component.publishRequested, 'emit');

        component.submitForm();
        await settle();

        expect(preview).toHaveBeenCalledTimes(1);
        expect(check).not.toHaveBeenCalled();
        expect(component.launchCheck).toEqual({ loading: false, canPublish: true, reasonKey: '' });
      });

      it('should not allow publishing an incomplete offer', async () => {
        persisted();
        await component.refreshLaunchCheck();
        expect(component.launchCheck.canPublish).toBeFalse();
        expect(component.launchCheck.reasonKey).toBe('CREATE_OFFER._publish_blocked_incomplete');
      });

      it('should ask the backend whether the offer can be launched when launch validation is on', async () => {
        environment.LAUNCH_VALIDATION_ENABLED = true;
        persisted();
        fillRest();
        const check = spyOn(api, 'checkOfferingLaunch').and.resolveTo({ canBeLaunched: false });

        await component.refreshLaunchCheck();
        expect(check).toHaveBeenCalledOnceWith('offer-1');
        expect(component.launchCheck).toEqual({ loading: false, canPublish: false, reasonKey: 'CREATE_OFFER._publish_blocked_requirements' });

        check.and.resolveTo({ canBeLaunched: true });
        await component.refreshLaunchCheck();
        expect(component.launchCheck.canPublish).toBeTrue();

        check.and.rejectWith(new Error('offline'));
        await component.refreshLaunchCheck();
        expect(component.launchCheck).toEqual({ loading: false, canPublish: false, reasonKey: 'CREATE_OFFER._publish_check_failed' });
      });

      it('should save the last step and publish the offer', async () => {
        persisted();
        fillRest();
        component.launchCheck = { loading: false, canPublish: true, reasonKey: '' };
        const patch = echoPatch();
        const stats = spyOn(eventMessage, 'emitProviderStatsTransition');
        const toast = spyOn(eventMessage, 'emitSpecCreated');
        const goBack = spyOn(component, 'goBack');

        await component.saveFromPreview(true);
        await settle();

        expect(patch).toHaveBeenCalledTimes(2);
        expect(patch.calls.argsFor(0)[0]).toEqual(jasmine.objectContaining({ category: [{ id: 'cat-1', href: 'cat-1' }] }));
        expect(patch.calls.argsFor(1)).toEqual([{ lifecycleStatus: 'Launched' }, 'offer-1']);
        expect(stats).toHaveBeenCalledWith({ entity: 'productOffering', previousLifecycleStatus: 'Active', nextLifecycleStatus: 'Launched' });
        expect(toast).toHaveBeenCalledWith('OFFERINGS._offer_publish_success');
        expect(goBack).toHaveBeenCalled();
      });

      it('should keep the offer saved as a draft when publishing fails', async () => {
        persisted();
        fillRest();
        component.launchCheck = { loading: false, canPublish: true, reasonKey: '' };
        spyOn(api, 'updateProductOffering').and.callFake((body: any) => body.lifecycleStatus === 'Launched'
          ? throwError(() => ({ status: 403, error: { error: 'Not ready' } }))
          : of({ id: 'offer-1', ...body }));
        const goBack = spyOn(component, 'goBack');

        await component.saveFromPreview(true);
        await settle();

        expect(goBack).not.toHaveBeenCalled();
        expect(component.showError).toBeTrue();
        expect(component.errorMessage).toContain('CREATE_OFFER._publish_error');
        expect(component.loading).toBeFalse();
      });

      it('should not publish when the launch check does not allow it', async () => {
        persisted();
        fillRest();
        component.launchCheck = { loading: false, canPublish: false, reasonKey: 'CREATE_OFFER._publish_blocked_requirements' };
        const patch = spyOn(api, 'updateProductOffering');

        await component.saveFromPreview(true);

        expect(patch).not.toHaveBeenCalled();
      });

      it('should save as a draft from the preview without publishing', async () => {
        persisted();
        fillRest();
        const patch = echoPatch();
        const toast = spyOn(eventMessage, 'emitSpecCreated');
        spyOn(component, 'goBack');

        await component.saveFromPreview(false);

        expect(patch).toHaveBeenCalledTimes(1);
        expect(patch.calls.mostRecent().args[0]).not.toEqual(jasmine.objectContaining({ lifecycleStatus: 'Launched' }));
        expect(toast).toHaveBeenCalledWith('CREATE_OFFER._draft_saved');
      });

      it('should only save the changes of an offer that is already published', async () => {
        component.formType = 'update';
        component.offer = { id: 'offer-1', lifecycleStatus: 'Launched', productOfferingTerm: [] };
        fillGeneralInfo();
        fillRest();
        (component as any).rememberSavedState();
        component.productOfferForm.get('generalInfo')?.patchValue({ name: 'Renamed' });
        const patch = spyOn(api, 'updateProductOffering').and.callFake((body: any) => of({ id: 'offer-1', lifecycleStatus: 'Launched', ...body }));
        const toast = spyOn(eventMessage, 'emitSpecCreated');
        spyOn(component, 'goBack');

        expect(component.isPublished).toBeTrue();
        await component.saveFromPreview(true);
        await settle();

        expect(patch).toHaveBeenCalledTimes(1);
        expect(patch.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ name: 'Renamed' }));
        expect(toast).toHaveBeenCalledWith('UPDATE_OFFER._update_success');
      });
    });
  });
});
