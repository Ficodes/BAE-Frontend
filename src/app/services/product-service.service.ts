import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { catchError, lastValueFrom, Observable, of } from 'rxjs';
import { environment } from 'src/environments/environment';
import { Category } from '../models/interfaces';
import { components } from "../models/product-catalog";
import { ProductOffering as ProductOfferingModel } from '../models/product.model';
import type { OfferingLaunchValidation } from '../models/offering-launch-validation';
import { extractComplianceLevelFromVcToken } from '../shared/compliance-credential.utils';
import { LocalStorageService } from "./local-storage.service";
import { PageResult, readTotalCount } from '../models/paginated-list';
type ProductOffering = components["schemas"]["ProductOffering"];

export interface CatalogPageResponse {
  items: any[];
  filteredPaginationToken: string | null;
  total?: number;
}

export interface ProductPageQuery {
  offset: number;
  limit: number;
  keywords?: string;
  categories?: Category[];
  sort?: string;
}

@Injectable({
  providedIn: 'root'
})
export class ApiServiceService {
  public static BASE_URL: String = environment.BASE_URL;
  public static API_PRODUCT: String = environment.PRODUCT_CATALOG;
  public static PRODUCT_LIMIT: number = environment.PRODUCT_LIMIT;
  public static CATALOG_LIMIT: number = environment.CATALOG_LIMIT;
  public static CATEGORY_LIMIT: number = environment.CATEGORY_LIMIT;

  constructor(private http: HttpClient, private localStorage: LocalStorageService) { }

  getAllProducts(): Observable<ProductOfferingModel[]> {
    const productsLimit = 100;
    let url = `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/productOffering?lifecycleStatus=Launched&limit=${productsLimit}`;
    return this.http.get<ProductOfferingModel[]>(url);
  }

  getProducts(page: any, keywords: any, sort?: any) {
    let url = `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/productOffering?limit=${ApiServiceService.PRODUCT_LIMIT}&offset=${page}&lifecycleStatus=Launched`;
    if (keywords != undefined) {
      url = url + '&keyword=' + keywords;
    }
    if (sort != undefined) {
      url = url + '&sort=' + sort;
    }

    return lastValueFrom(this.http.get<any[]>(url));
  }

  async getProductsDetails(offers: any[]) {
    let normalized: any[] = [];

    if (Array.isArray(offers)) {
      normalized = offers;
    } else if (offers && typeof offers === 'object') {
      normalized = [offers]; // wrap single object into array
    }
    return await Promise.all(normalized.map(async (offer: any): Promise<ProductOffering> => {
      try {
        // Getting specs and prices in parallel
        const [spec, prodPrices] = await Promise.all([
          offer.productSpecification?.id
            ? this.getProductSpecification(offer.productSpecification.id)
            : Promise.resolve(undefined),
          offer.productOfferingPrice?.length
            ? this.getProductPrices(offer.productOfferingPrice.map((p: { id: any; }) => p.id))
            : Promise.resolve([])
        ]);

        // Building `ProductOffering` object
        return {
          id: offer.id,
          href: offer.href,
          name: offer.name,
          description: offer.description,
          isBundle: offer.isBundle,
          isSellable: offer.isSellable,
          lastUpdate: offer.lastUpdate,
          lifecycleStatus: offer.lifecycleStatus,
          statusReason: offer.statusReason,
          version: offer.version,
          agreement: offer.agreement ?? [],
          attachment: spec?.attachment ?? [],
          bundledProductOffering: offer.bundledProductOffering ?? [],
          category: offer.category ?? [],
          channel: offer.channel ?? [],
          marketSegment: offer.marketSegment ?? [],
          place: offer.place ?? [],
          prodSpecCharValueUse: offer.prodSpecCharValueUse ?? [],
          productOfferingPrice: prodPrices ?? [],
          productOfferingRelationship: offer.productOfferingRelationship ?? [],
          productOfferingTerm: offer.productOfferingTerm ?? [],
          productSpecification: spec ?? offer.productSpecification,
          resourceCandidate: offer.resourceCandidate,
          serviceCandidate: offer.serviceCandidate,
          serviceLevelAgreement: offer.serviceLevelAgreement,
          validFor: offer.validFor,
          "@baseType": offer["@baseType"],
          "@schemaLocation": offer["@schemaLocation"],
          "@type": offer["@type"]
        };
      } catch (error) {
        console.error(`Error processing product ${offer.id}:`, error);
        return offer; // If error returns the original offer
      }
    }));
  }

  catalogHasLaunchedOffers(catalogId: any): Promise<boolean> {
    let url = `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/catalog/${catalogId}/productOffering?lifecycleStatus=Launched&limit=1`;

    return lastValueFrom(this.http.get<any[]>(url))
      .then(res => Array.isArray(res) && res.length > 0)
      .catch(() => false);
  }

  getProductById(id: any) {
    let url = `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/productOffering/${id}`;

    return lastValueFrom(this.http.get<any>(url));
  }

  getProductOfferByOwner(page: any, status: any[], partyId: any, sort: any, isBundle: any) {
    let url = `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/productOffering?limit=${ApiServiceService.PRODUCT_LIMIT}&offset=${page}&relatedParty.id=${partyId}`;

    if (sort != undefined) {
      url = url + '&sort=' + sort
    }
    if (isBundle != undefined) {
      url = url + '&isBundle=' + isBundle
    }
    let lifeStatus = ''
    if (status.length > 0) {
      for (let i = 0; i < status.length; i++) {
        if (i == status.length - 1) {
          lifeStatus = lifeStatus + status[i]
        } else {
          lifeStatus = lifeStatus + status[i] + ','
        }
      }
      url = url + '&lifecycleStatus=' + lifeStatus;
    }

    return lastValueFrom(this.http.get<any>(url));
  }

  /** Launched offerings for the marketplace search, with the X-Total-Count total when the API sends it. */
  getLaunchedProductsPage(query: ProductPageQuery): Promise<PageResult<any>> {
    let url = `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/productOffering?limit=${query.limit}&offset=${query.offset}&lifecycleStatus=Launched`;
    url += this.productPageFilters(query);
    if (query.sort != undefined) {
      url = url + '&sort=' + query.sort;
    }
    return this.getPage(url);
  }

  /** Launched offerings of a catalog, with the X-Total-Count total when the API sends it. */
  getCatalogProductsPage(catalogId: string, query: ProductPageQuery): Promise<PageResult<any>> {
    const url = `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/catalog/${catalogId}/productOffering?lifecycleStatus=Launched&limit=${query.limit}&offset=${query.offset}`
      + this.productPageFilters(query);
    return this.getPage(url);
  }

  /** Launched offerings owned by an organization, with the X-Total-Count total when the API sends it. */
  getOwnerProductsPage(partyId: string, query: ProductPageQuery): Promise<PageResult<any>> {
    const url = `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/productOffering?limit=${query.limit}&offset=${query.offset}&relatedParty.id=${partyId}&lifecycleStatus=Launched`
      + this.productPageFilters(query);
    return this.getPage(url);
  }

  private productPageFilters(query: ProductPageQuery): string {
    let filters = '';
    const categoryIds = (Array.isArray(query.categories) ? query.categories : [])
      .map(category => category?.id)
      .filter(id => id != null && id !== '');
    if (categoryIds.length > 0) {
      filters += '&category.id=' + categoryIds.join(',');
    }
    if (query.keywords != undefined) {
      filters += '&keyword=' + query.keywords;
    }
    return filters;
  }

  private getPage(url: string): Promise<PageResult<any>> {
    return lastValueFrom(this.http.get<any[]>(url, { observe: 'response' })).then(response => ({
      items: Array.isArray(response.body) ? response.body : [],
      total: readTotalCount(response.headers)
    }));
  }

  getProductSpecification(id: any) {
    let url = `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/productSpecification/${id}`;

    return lastValueFrom(this.http.get<any>(url));
  }

  checkOfferingLaunch(id: string): Promise<OfferingLaunchValidation> {
    const url = `${ApiServiceService.BASE_URL}/offering/${id}/launch`;
    return lastValueFrom(this.http.get<OfferingLaunchValidation>(url));
  }

  getProductPrice(id: any) {
    let url = `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/productOfferingPrice/${id}`

    return lastValueFrom(this.http.get<any>(url));
  }

  getProductPrices(ids: any[]): Promise<any[]> {
    if (!ids || ids.length === 0) {
      return Promise.resolve([]);
    }
    const url = `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/productOfferingPrice?id=${ids.join(',')}&limit=${ids.length}`;
    return lastValueFrom(this.http.get<any[]>(url)).then(prices => {
      const byId = new Map((prices ?? []).map((p: any) => [p.id, p]));
      return ids.map(id => byId.get(id)).filter((p: any) => p != null);
    });
  }

  async getOfferingPricesByUsageSpecId(usageSpecId: string): Promise<any[]> {
    return this.getPaginatedCatalogItems('productOfferingPrice', {
      usageSpecId
    });
  }

  async getOfferingPricesByBundledPopRelationshipId(priceComponentId: string): Promise<any[]> {
    return this.getPaginatedCatalogItems('productOfferingPrice', {
      'bundledPopRelationship.id': priceComponentId
    });
  }

  async getProductOfferingsByPricePlanId(pricePlanId: string): Promise<any[]> {
    return this.getPaginatedCatalogItems('productOffering', {
      'productOfferingPrice.id': pricePlanId
    });
  }

  private async getPaginatedCatalogItems(resource: string, filters: Record<string, string | number>): Promise<any[]> {
    const limit = 100;
    let offset = 0;
    const items: any[] = [];

    while (true) {
      const query = [
        `limit=${limit}`,
        `offset=${offset}`,
        ...Object.entries(filters).map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
      ].join('&');
      const url = `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/${resource}?${query}`;
      const page = await lastValueFrom(this.http.get<any[]>(url));
      const pageItems = Array.isArray(page) ? page : [];

      items.push(...pageItems);

      if (pageItems.length < limit) {
        break;
      }

      offset += limit;
    }

    return items;
  }

  getLaunchedCategories() {
    let url = `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/category?limit=${ApiServiceService.CATEGORY_LIMIT}&lifecycleStatus=Launched`;

    return lastValueFrom(
      this.http.get<any[]>(url).pipe(
        catchError(error => {
          console.error("Error getting categories:", error);
          return of([]);
        })
      )
    );
  }

  getCategories(status: any[]) {
    let url = `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/category?limit=${ApiServiceService.CATEGORY_LIMIT}`;
    let lifeStatus = ''
    if (status.length > 0) {
      for (let i = 0; i < status.length; i++) {
        if (i == status.length - 1) {
          lifeStatus = lifeStatus + status[i]
        } else {
          lifeStatus = lifeStatus + status[i] + ','
        }
      }
      url = url + '&lifecycleStatus=' + lifeStatus;
    }

    return lastValueFrom(
      this.http.get<any[]>(url).pipe(
        catchError(error => {
          console.error("Error getting categories:", error);
          return of([]);
        })
      )
    );
  }

  async getDefaultCategories() {
    let categories: any[] = [];
    if (environment.DFT_CATALOG_ID && environment.DFT_CATALOG_ID !== '') {
      // Return the default catalog categories
      const catalog = await this.getCatalog(environment.DFT_CATALOG_ID);
      if (catalog.category) {
        categories = await Promise.all(catalog.category.map(async (category: any) => {
          return this.getCategoryById(category.id)
        }));
      }
    } else {
      // Return all the launched categories
      categories = await this.getLaunchedCategories();
    }

    return categories;
  }

  getCategoryById(id: any) {
    let url = `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/category/${id}`;

    return lastValueFrom(this.http.get<any>(url));
  }

  getCategoriesByParentId(id: any) {
    let url = `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/category?parentId=${id}`;

    return lastValueFrom(this.http.get<any[]>(url));
  }

  postCategory(category: any) {
    let url = `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/category`;

    return this.http.post<any>(url, category);
  }

  updateCategory(category: any, id: any) {
    let url = `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/category/${id}`;

    return this.http.patch<any>(url, category);
  }

  getCatalogs(page: any, keyword: any): Promise<any> {
    return this.getCatalogsWithLimit(page, keyword, ApiServiceService.CATALOG_LIMIT);
  }

  getCatalogsWithLimit(page: any, keyword: any, limit: number): Promise<any> {
    let url = `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/catalog?limit=${limit}&offset=${page}&lifecycleStatus=Launched`;
    if (keyword != undefined) {
      url = `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/catalog?limit=${limit}&offset=${page}&lifecycleStatus=Launched&keyword=${keyword}`;
    }
    console.log('getcatalogs')
    console.log(this)

    return lastValueFrom(this.http.get<any>(url));
  }

  getLaunchedCatalogsPage(
    page: any,
    keyword: any,
    limit: number,
    filteredPaginationToken?: string | null,
    relatedPartyId?: string | null
  ): Promise<CatalogPageResponse> {
    const tokenRequestHeader = 'X-Filtered-Pagination-Token';
    const tokenResponseHeader = 'x-filtered-pagination-token';
    let url = `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/catalog?limit=${limit}&offset=${page}&lifecycleStatus=Launched`;
    if (keyword != undefined) {
      url = url + `&keyword=${keyword}`;
    }
    if (relatedPartyId) {
      url = url + `&relatedParty.id=${relatedPartyId}`;
    }

    let options: { observe: 'response', headers?: { [header: string]: string } } = { observe: 'response' };
    if (filteredPaginationToken && !relatedPartyId) {
      options.headers = { [tokenRequestHeader]: filteredPaginationToken };
    }

    return lastValueFrom(this.http.get<any[]>(url, options)).then(response => ({
      items: response.body ?? [],
      filteredPaginationToken: response.headers.get(tokenResponseHeader)
        || response.headers.get(tokenRequestHeader),
      total: readTotalCount(response.headers)
    }));
  }

  getCatalogsByUser(page: any, keyword: any, status: any[], partyId: any) {
    let url = `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/catalog?limit=${ApiServiceService.CATALOG_LIMIT}&offset=${page}&relatedParty.id=${partyId}`;
    let lifeStatus = ''
    if (status)
      if (status.length > 0) {
        for (let i = 0; i < status.length; i++) {
          if (i == status.length - 1) {
            lifeStatus = lifeStatus + status[i]
          } else {
            lifeStatus = lifeStatus + status[i] + ','
          }
        }
        url = url + '&lifecycleStatus=' + lifeStatus;
      }

    if (keyword != undefined) {
      url = url + `&keyword=${keyword}`;
    }

    return lastValueFrom(this.http.get<any>(url));
  }

  getCatalog(id: any) {
    let url = `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/catalog/${id}`;

    return lastValueFrom(this.http.get<any>(url));
  }

  postCatalog(catalog: any) {
    let url = `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/catalog`;

    return this.http.post<any>(url, catalog);
  }

  postAdminCatalog(catalog: any) {
    let url = `${ApiServiceService.BASE_URL}/admin/catalog/catalog`;

    return this.http.post<any>(url, catalog);
  }

  createDefaultCatalog(catalog: any) {
    let url = `${ApiServiceService.BASE_URL}/admin/defaultcatalog/create`;

    return this.http.post<any>(url, catalog);
  }

  updateCatalog(catalog: any, id: any) {
    let url = `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/catalog/${id}`;

    return this.http.patch<any>(url, catalog);
  }

  updateAdminCatalog(catalog: any, id: any) {
    let url = `${ApiServiceService.BASE_URL}/admin/catalog/catalog/${id}`;

    return this.http.patch<any>(url, catalog);
  }

  setDefaultCatalog(catalogId: string) {
    let url = `${ApiServiceService.BASE_URL}/admin/defaultcatalog`;

    return this.http.post<any>(url, { catalogId });
  }

  getServiceSpec(id: any) {
    let url = `${ApiServiceService.BASE_URL}/service/serviceSpecification/${id}`;

    return lastValueFrom(this.http.get<any>(url));
  }

  getResourceSpec(id: any) {
    let url = `${ApiServiceService.BASE_URL}/resource/resourceSpecification/${id}`;

    return lastValueFrom(this.http.get<any>(url));
  }

  postOfferingPrice(price: any) {
    //POST - El item va en el body de la petición
    let url = `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/productOfferingPrice`;
    return this.http.post<any>(url, price);
  }

  updateOfferingPrice(price: any, id: any) {
    //POST - El item va en el body de la petición
    let url = `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/productOfferingPrice/${id}`;
    return this.http.patch<any>(url, price);
  }

  getOfferingPrice(id: any) {
    //POST - El item va en el body de la petición
    let url = `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/productOfferingPrice/${id}`;
    return lastValueFrom(this.http.get<any>(url));
  }

  postProductOffering(prod: any, catalogId: any) {
    //POST - El item va en el body de la petición
    let url = `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/catalog/${catalogId}/productOffering`;
    if (!catalogId) {
      url = `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/productOffering`;
    }
    return this.http.post<any>(url, prod);
  }

  /** Permanently deletes an offer (and, in the backend, its prices); only allowed for drafts (Active). */
  deleteProductOffering(id: string) {
    const url = `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/productOffering/${id}`;
    return this.http.delete<void>(url);
  }

  updateProductOffering(prod: any, id: any) {
    //POST - El item va en el body de la petición
    let url = `${ApiServiceService.BASE_URL}${ApiServiceService.API_PRODUCT}/productOffering/${id}`;
    return this.http.patch<any>(url, prod);
  }

  postSLA(sla: any) {
    //POST - El item va en el body de la petición
    let url = `${ApiServiceService.BASE_URL}/SLAManagement/sla`;
    return this.http.post<any>(url, sla);
  }

  getSLA(id: any) {
    //POST - El item va en el body de la petición
    let url = `${ApiServiceService.BASE_URL}/SLAManagement/sla/${id}`;
    return lastValueFrom(this.http.get<any>(url));
  }

  getComplianceLevel(prodSpec: any) {
    let level = 'NL';

    if (prodSpec.productSpecCharacteristic != undefined) {
      let vcProf = prodSpec.productSpecCharacteristic.find(((p: any) => {
        return p.name === `Compliance:VC`
      }));

      if (vcProf) {
        const vcToken: any = vcProf.productSpecCharacteristicValue?.at(0)?.value
        level = extractComplianceLevelFromVcToken(vcToken);
      }
    }

    return level;
    //return 'BL'
    //return 'P'
    //return 'PP'
  }
}
