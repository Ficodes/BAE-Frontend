import { TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import { RouterTestingModule } from '@angular/router/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ApiServiceService } from './product-service.service';

describe('ApiServiceService', () => {
  let service: ApiServiceService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule, RouterTestingModule, TranslateModule.forRoot()] });
    service = TestBed.inject(ApiServiceService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should expose the filtered pagination token from launched catalog responses', async () => {
    const resultPromise = service.getLaunchedCatalogsPage(0, undefined, 12);

    const req = httpMock.expectOne(request =>
      request.method === 'GET'
      && request.urlWithParams === `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/catalog?limit=12&offset=0&lifecycleStatus=Launched`
    );
    expect(req.request.headers.has('X-Filtered-Pagination-Token')).toBeFalse();
    req.flush([{ id: 'catalog-1' }], {
      headers: { 'x-filtered-pagination-token': 'next-token' }
    });

    await expectAsync(resultPromise).toBeResolvedTo({
      items: [{ id: 'catalog-1' }],
      filteredPaginationToken: 'next-token',
      total: undefined
    });
  });

  it('should send the filtered pagination token header for public launched catalog requests', async () => {
    const resultPromise = service.getLaunchedCatalogsPage(12, 'cloud', 12, 'current-token');

    const req = httpMock.expectOne(request =>
      request.method === 'GET'
      && request.urlWithParams === `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/catalog?limit=12&offset=12&lifecycleStatus=Launched&keyword=cloud`
    );
    expect(req.request.headers.get('X-Filtered-Pagination-Token')).toBe('current-token');
    req.flush([], {});

    await expectAsync(resultPromise).toBeResolvedTo({
      items: [],
      filteredPaginationToken: null,
      total: undefined
    });
  });

  it('should not send the filtered pagination token header when a relatedParty filter is present', async () => {
    const resultPromise = service.getLaunchedCatalogsPage(0, undefined, 12, 'current-token', 'organization-1');

    const req = httpMock.expectOne(request =>
      request.method === 'GET'
      && request.urlWithParams === `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/catalog?limit=12&offset=0&lifecycleStatus=Launched&relatedParty.id=organization-1`
    );
    expect(req.request.headers.has('X-Filtered-Pagination-Token')).toBeFalse();
    req.flush([]);

    await expectAsync(resultPromise).toBeResolvedTo({
      items: [],
      filteredPaginationToken: null,
      total: undefined
    });
  });

  it('should expose X-Total-Count from launched catalog responses', async () => {
    const resultPromise = service.getLaunchedCatalogsPage(0, undefined, 12);

    httpMock.expectOne(request =>
      request.urlWithParams === `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/catalog?limit=12&offset=0&lifecycleStatus=Launched`
    ).flush([{ id: 'catalog-1' }], { headers: { 'X-Total-Count': '25' } });

    expect((await resultPromise).total).toBe(25);
  });

  it('should request catalog product offerings with keyword and categories and read X-Total-Count', async () => {
    const resultPromise = service.getCatalogProductsPage('catalog-1', {
      offset: 6,
      limit: 6,
      keywords: 'edge',
      categories: [{ id: 'category-1', name: 'IaaS' }, { id: 'category-2', name: 'PaaS' }]
    });

    const req = httpMock.expectOne(request =>
      request.method === 'GET'
      && request.urlWithParams === `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/catalog/catalog-1/productOffering?lifecycleStatus=Launched&limit=6&offset=6&category.id=category-1,category-2&keyword=edge`
    );
    req.flush([{ id: 'offer-1' }], { headers: { 'X-Total-Count': '13' } });

    await expectAsync(resultPromise).toBeResolvedTo({ items: [{ id: 'offer-1' }], total: 13 });
  });

  it('should leave the total undefined when X-Total-Count is missing or invalid', async () => {
    const missing = service.getLaunchedProductsPage({ offset: 0, limit: 12 });
    httpMock.expectOne(request =>
      request.urlWithParams === `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/productOffering?limit=12&offset=0&lifecycleStatus=Launched`
    ).flush([{ id: 'offer-1' }]);
    expect((await missing).total).toBeUndefined();

    const invalid = service.getLaunchedProductsPage({ offset: 0, limit: 12, keywords: 'edge' });
    httpMock.expectOne(request =>
      request.urlWithParams === `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/productOffering?limit=12&offset=0&lifecycleStatus=Launched&keyword=edge`
    ).flush([], { headers: { 'X-Total-Count': 'abc' } });
    expect((await invalid).total).toBeUndefined();
  });

  it('should request launched offerings of an organization', async () => {
    const resultPromise = service.getOwnerProductsPage('org-1', { offset: 0, limit: 6 });

    httpMock.expectOne(request =>
      request.urlWithParams === `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/productOffering?limit=6&offset=0&relatedParty.id=org-1&lifecycleStatus=Launched`
    ).flush([], { headers: { 'X-Total-Count': '0' } });

    await expectAsync(resultPromise).toBeResolvedTo({ items: [], total: 0 });
  });

  it('should create the default catalog through the admin default catalog endpoint', () => {
    const payload = {
      name: 'Default Catalog',
      description: 'Main marketplace catalog'
    };

    service.createDefaultCatalog(payload).subscribe(response => {
      expect(response).toEqual({ id: 'catalog-1' });
    });

    const req = httpMock.expectOne(request =>
      request.method === 'POST'
      && request.url === `${ApiServiceService.BASE_URL}/admin/defaultcatalog/create`
    );
    expect(req.request.body).toEqual(payload);
    req.flush({ id: 'catalog-1' });
  });

  it('should request all product offering price pages by usage spec id', async () => {
    const firstPage = Array.from({ length: 100 }, (_, index) => ({ id: `component-${index}` }));
    const secondPage = [{ id: 'component-last' }];
    const promise = service.getOfferingPricesByUsageSpecId('usage-1');

    const firstReq = httpMock.expectOne(request =>
      request.method === 'GET'
      && request.urlWithParams === `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/productOfferingPrice?limit=100&offset=0&usageSpecId=usage-1`
    );
    firstReq.flush(firstPage);
    await Promise.resolve();

    const secondReq = httpMock.expectOne(request =>
      request.method === 'GET'
      && request.urlWithParams === `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/productOfferingPrice?limit=100&offset=100&usageSpecId=usage-1`
    );
    secondReq.flush(secondPage);

    await expectAsync(promise).toBeResolvedTo([...firstPage, ...secondPage]);
  });

  it('should request all product offering pages by price plan id', async () => {
    const promise = service.getProductOfferingsByPricePlanId('plan-1');

    const req = httpMock.expectOne(request =>
      request.method === 'GET'
      && request.urlWithParams === `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/productOffering?limit=100&offset=0&productOfferingPrice.id=plan-1`
    );
    req.flush([{ id: 'offer-1' }]);

    await expectAsync(promise).toBeResolvedTo([{ id: 'offer-1' }]);
  });
});
