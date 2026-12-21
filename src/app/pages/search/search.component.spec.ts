import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { ActivatedRoute, NavigationStart, Router } from '@angular/router';
import { Subject } from 'rxjs';

import { SearchComponent } from './search.component';
import { ApiServiceService } from 'src/app/services/product-service.service';
import { LocalStorageService } from '../../services/local-storage.service';
import { EventMessageService } from '../../services/event-message.service';
import { SearchStateService } from '../../services/search-state.service';
import { LoginServiceService } from 'src/app/services/login-service.service';
import { ThemeService } from 'src/app/services/theme.service';
import { PriceServiceService } from 'src/app/services/price-service.service';

describe('SearchComponent', () => {
  let component: SearchComponent;
  let fixture: ComponentFixture<SearchComponent>;
  let apiSpy: jasmine.SpyObj<ApiServiceService>;
  let localStorageSpy: jasmine.SpyObj<LocalStorageService>;
  let eventMessageSpy: jasmine.SpyObj<EventMessageService>;
  let priceSpy: jasmine.SpyObj<PriceServiceService>;
  let stateMock: {
    pager: any;
    keywords: string | undefined;
    hasState: jasmine.Spy;
    save: jasmine.Spy;
    clear: jasmine.Spy;
  };
  let routerSpy: jasmine.SpyObj<Router>;
  let routeParamGetSpy: jasmine.Spy;
  let messages$: Subject<any>;
  let routerEvents$: Subject<any>;

  const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 0));

  beforeEach(async () => {
    apiSpy = jasmine.createSpyObj<ApiServiceService>('ApiServiceService', ['getProductsDetails', 'getLaunchedProductsPage']);
    localStorageSpy = jasmine.createSpyObj<LocalStorageService>('LocalStorageService', [
      'getObject',
      'getItem',
      'removeCategoryFilter',
      'removeItem',
      'setItem',
      'setObject',
    ]);
    eventMessageSpy = jasmine.createSpyObj<EventMessageService>('EventMessageService', [
      'emitAddedFilter',
      'emitFilterShown',
      'emitFiltersCommitted',
      'emitRemovedFilter',
    ]);
    priceSpy = jasmine.createSpyObj<PriceServiceService>('PriceServiceService', ['isCustomOffering']);
    routerSpy = jasmine.createSpyObj<Router>('Router', ['navigate'], {
      events: undefined,
    });
    messages$ = new Subject<any>();
    (eventMessageSpy as any).messages$ = messages$.asObservable();

    routerEvents$ = new Subject<any>();
    Object.defineProperty(routerSpy, 'events', { value: routerEvents$.asObservable() });

    routeParamGetSpy = jasmine.createSpy('paramMap.get').and.returnValue(null);

    stateMock = {
      pager: null,
      keywords: undefined,
      hasState: jasmine.createSpy('hasState').and.returnValue(false),
      save: jasmine.createSpy('save'),
      clear: jasmine.createSpy('clear'),
    };

    apiSpy.getLaunchedProductsPage.and.resolveTo({ items: [] });
    apiSpy.getProductsDetails.and.callFake(async (items: any[]) => items as any);
    priceSpy.isCustomOffering.and.resolveTo(false);
    localStorageSpy.getObject.and.callFake((key: string) => {
      if (key === 'selected_categories') return [];
      if (key === 'login_items') return {};
      if (key === 'feedback') return {};
      return {};
    });
    localStorageSpy.getItem.and.returnValue(null);
    spyOn(window, 'scrollTo');

    await TestBed.configureTestingModule({
      schemas: [NO_ERRORS_SCHEMA],
      declarations: [SearchComponent],
      imports: [TranslateModule.forRoot()],
      providers: [
        { provide: ApiServiceService, useValue: apiSpy },
        { provide: LocalStorageService, useValue: localStorageSpy },
        { provide: EventMessageService, useValue: eventMessageSpy },
        { provide: SearchStateService, useValue: stateMock },
        { provide: LoginServiceService, useValue: {} },
        { provide: PriceServiceService, useValue: priceSpy },
        { provide: ThemeService, useValue: { currentTheme$: new Subject<any>().asObservable() } },
        { provide: Router, useValue: routerSpy },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: { get: routeParamGetSpy },
            },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SearchComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    routerEvents$.complete();
    messages$.complete();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('constructor should refresh selections for AddedFilter and RemovedFilter events', async () => {
    const getProductsSpy = spyOn(component, 'getProducts').and.resolveTo();
    const checkPanelSpy = spyOn(component, 'checkPanel').and.stub();

    messages$.next({ type: 'AddedFilter' });
    messages$.next({ type: 'RemovedFilter' });
    await flushPromises();

    expect(getProductsSpy).not.toHaveBeenCalled();
    expect(checkPanelSpy).toHaveBeenCalledTimes(2);
  });

  it('constructor should close feedback when CloseFeedback event arrives', () => {
    component.feedback = true;

    messages$.next({ type: 'CloseFeedback' });

    expect(component.feedback).toBeFalse();
  });

  it('FiltersCommitted should reload normal search with configured filter IDs intact', async () => {
    const filters = [{ id: 'procurement_type::Request Quote', name: 'Request Quote' }];
    localStorageSpy.getObject.and.callFake((key: string) => key === 'selected_categories' ? filters : {});
    component.keywords = 'cloud';

    messages$.next({ type: 'FiltersCommitted' });
    await flushPromises();

    expect(apiSpy.getLaunchedProductsPage).toHaveBeenCalledWith({
      offset: 0,
      limit: component.PAGE_SIZE,
      keywords: 'cloud',
      categories: filters as any,
    });
    expect(localStorageSpy.removeCategoryFilter).not.toHaveBeenCalled();
  });

  it('ngOnInit should restore state and skip loading when cached state exists', async () => {
    stateMock.pager = {
      mode: 'numbered',
      items: [{ id: 'p1' }],
      total: 30,
      pageIndex: 1,
      nextOffset: 0,
      cursor: null,
      hasMore: false,
    };
    stateMock.keywords = 'edge';
    stateMock.hasState.and.returnValue(true);
    routeParamGetSpy.and.callFake((key: string) => (key === 'keywords' ? 'from-route' : null));

    await component.ngOnInit();

    expect(component.products).toEqual([{ id: 'p1' }] as any);
    expect(component.pager.mode()).toBe('numbered');
    expect(component.pager.pageIndex()).toBe(1);
    expect(component.keywords).toBe('edge');
    expect(component.searchField.value).toBe('edge');
    // Only the next page is prefetched; the visible one comes from the saved state.
    expect(apiSpy.getLaunchedProductsPage).toHaveBeenCalledTimes(1);
    expect(apiSpy.getLaunchedProductsPage.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({
      offset: component.PAGE_SIZE * 2,
      keywords: 'edge',
    }));
  });

  it('ngOnInit should load products when there is no cached state', async () => {
    stateMock.hasState.and.returnValue(false);
    routeParamGetSpy.and.callFake((key: string) => (key === 'keywords' ? 'cloud' : null));
    apiSpy.getLaunchedProductsPage.and.resolveTo({ items: [{ id: 'p1' }], total: 1 });

    await component.ngOnInit();
    await flushPromises();

    expect(component.keywords).toBe('cloud');
    expect(component.searchField.value).toBe('cloud');
    expect(apiSpy.getLaunchedProductsPage).toHaveBeenCalled();
    expect(component.products).toEqual([{ id: 'p1' }] as any);
    expect(component.pager.mode()).toBe('numbered');
    expect(stateMock.save).toHaveBeenCalled();
  });

  it('ngOnInit should mark navigation target on router navigation events', async () => {
    await component.ngOnInit();

    routerEvents$.next(new NavigationStart(1, '/search/urn:ngsi-ld:product-offering:1'));
    expect((component as any).navigatingToDetail).toBeTrue();

    routerEvents$.next(new NavigationStart(2, '/search'));
    expect((component as any).navigatingToDetail).toBeFalse();
  });

  it('getProducts should request the first page, enrich it and persist state', async () => {
    component.keywords = 'gpu';
    localStorageSpy.getObject.and.callFake((key: string) => {
      if (key === 'selected_categories') return [{ id: 'cat-1' }];
      return {};
    });
    apiSpy.getLaunchedProductsPage.and.resolveTo({ items: [{ id: 'p1' }], total: 20 });

    await component.getProducts();
    await flushPromises();

    expect(stateMock.clear).toHaveBeenCalled();
    expect(apiSpy.getLaunchedProductsPage.calls.argsFor(0)[0]).toEqual({
      offset: 0,
      limit: component.PAGE_SIZE,
      keywords: 'gpu',
      categories: [{ id: 'cat-1' }] as any,
    });
    expect(apiSpy.getProductsDetails.calls.argsFor(0)[0]).toEqual([{ id: 'p1' }] as any);
    expect(component.products).toEqual([{ id: 'p1' }] as any);
    expect(component.loading).toBeFalse();
    expect(component.resultCount).toBe(20);
    expect(stateMock.save).toHaveBeenCalledWith({
      pager: jasmine.objectContaining({ mode: 'numbered', items: [{ id: 'p1' }], total: 20, pageIndex: 0 }),
      keywords: 'gpu',
    });
  });

  it('getProducts should send no categories when nothing is stored (Show all)', async () => {
    // LocalStorageService.getObject returns {} for a missing key.
    localStorageSpy.getObject.and.returnValue({});
    apiSpy.getLaunchedProductsPage.and.resolveTo({ items: [{ id: 'p1' }], total: 1 });

    await component.getProducts();

    expect(apiSpy.getLaunchedProductsPage.calls.argsFor(0)[0].categories).toEqual([]);
    expect(component.products).toEqual([{ id: 'p1' }] as any);
  });

  it('getProducts should fall back to load more without X-Total-Count', async () => {
    apiSpy.getLaunchedProductsPage.and.resolveTo({ items: [{ id: 'p1' }] });

    await component.getProducts();

    expect(component.pager.mode()).toBe('loadMore');
    expect(component.resultCount).toBe(1);
  });

  it('filterSearch should use search text when provided', async () => {
    const event = { preventDefault: jasmine.createSpy('preventDefault') };
    component.searchField.setValue('kubernetes');
    const updateSpy = spyOn(component, 'updateQueryParams').and.stub();
    const getProductsSpy = spyOn(component, 'getProducts').and.resolveTo();

    await component.filterSearch(event);

    expect(event.preventDefault).toHaveBeenCalled();
    expect(component.keywords).toBe('kubernetes');
    expect(updateSpy).toHaveBeenCalledWith('kubernetes');
    expect(getProductsSpy).toHaveBeenCalledWith();
  });

  it('filterSearch should clear keywords when search field is empty', async () => {
    const event = { preventDefault: jasmine.createSpy('preventDefault') };
    component.searchField.setValue('');
    const updateSpy = spyOn(component, 'updateQueryParams').and.stub();
    const getProductsSpy = spyOn(component, 'getProducts').and.resolveTo();

    await component.filterSearch(event);

    expect(component.keywords).toBeUndefined();
    expect(updateSpy).toHaveBeenCalledWith(undefined as any);
    expect(getProductsSpy).toHaveBeenCalledWith();
  });

  it('onUnifiedSearch should treat whitespace-only search as empty', async () => {
    const event = { preventDefault: jasmine.createSpy('preventDefault') };
    component.searchField.setValue('   ');
    const updateSpy = spyOn(component, 'updateQueryParams').and.stub();
    const getProductsSpy = spyOn(component, 'getProducts').and.resolveTo();

    await component.onUnifiedSearch(event);

    expect(event.preventDefault).toHaveBeenCalled();
    expect(component.keywords).toBeUndefined();
    expect(updateSpy).toHaveBeenCalledWith(undefined as any);
    expect(getProductsSpy).toHaveBeenCalledWith();
  });

  it('onUnifiedSearch should submit trimmed keywords through normal search', async () => {
    const event = { preventDefault: jasmine.createSpy('preventDefault') };
    component.searchField.setValue('  cloud  ');
    const updateSpy = spyOn(component, 'updateQueryParams').and.stub();
    const getProductsSpy = spyOn(component, 'getProducts').and.resolveTo();

    await component.onUnifiedSearch(event);

    expect(event.preventDefault).toHaveBeenCalled();
    expect(component.keywords).toBe('cloud');
    expect(updateSpy).toHaveBeenCalledWith('cloud');
    expect(getProductsSpy).toHaveBeenCalledWith();
  });

  it('updateQueryParams should navigate with and without keywords', () => {
    component.updateQueryParams('ai');
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/search', { keywords: 'ai' }], { replaceUrl: true });

    component.updateQueryParams(null);
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/search'], { replaceUrl: true });
  });

  it('checkPanel should toggle panel visibility and emit only on state change', () => {
    localStorageSpy.getObject.and.returnValue([{ id: 'cat-1' }] as any);
    component.showPanel = false;

    component.checkPanel();

    expect(component.showPanel).toBeTrue();
    expect(eventMessageSpy.emitFilterShown).toHaveBeenCalledWith(true);
    expect(localStorageSpy.setItem).toHaveBeenCalledWith('is_filter_panel_shown', 'true');

    eventMessageSpy.emitFilterShown.calls.reset();
    localStorageSpy.setItem.calls.reset();
    component.checkPanel();

    expect(eventMessageSpy.emitFilterShown).not.toHaveBeenCalled();
    expect(localStorageSpy.setItem).not.toHaveBeenCalled();
  });

  it('onClick should close drawer when open', () => {
    component.showDrawer = true;
    const detectSpy = spyOn((component as any).cdr, 'detectChanges');

    component.onClick();

    expect(component.showDrawer).toBeFalse();
    expect(detectSpy).not.toHaveBeenCalled();
  });

  it('ngOnDestroy should clear selected filters and state when not navigating to detail', () => {
    const catA = { id: 'c1' };
    const catB = { id: 'c2' };
    localStorageSpy.getObject.and.callFake((key: string) => {
      if (key === 'selected_categories') return [catA, catB];
      return {};
    });
    (component as any).navigatingToDetail = false;

    component.ngOnDestroy();

    expect(localStorageSpy.removeCategoryFilter).toHaveBeenCalledWith(catA as any);
    expect(localStorageSpy.removeCategoryFilter).toHaveBeenCalledWith(catB as any);
    expect(eventMessageSpy.emitRemovedFilter).toHaveBeenCalledWith(catA as any);
    expect(eventMessageSpy.emitRemovedFilter).toHaveBeenCalledWith(catB as any);
    expect(stateMock.clear).toHaveBeenCalled();
  });

  it('ngOnDestroy should skip cleanup when navigating to product detail', () => {
    (component as any).navigatingToDetail = true;

    component.ngOnDestroy();

    expect(localStorageSpy.removeCategoryFilter).not.toHaveBeenCalled();
    expect(eventMessageSpy.emitRemovedFilter).not.toHaveBeenCalled();
    expect(stateMock.clear).not.toHaveBeenCalled();
  });
});
