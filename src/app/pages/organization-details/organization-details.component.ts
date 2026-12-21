import { Component, OnInit, OnDestroy, AfterViewInit, ChangeDetectorRef, ElementRef, HostListener, ViewChild, Renderer2 } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormControl } from '@angular/forms';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AccountServiceService } from 'src/app/services/account-service.service';
import { ApiServiceService } from 'src/app/services/product-service.service';
import {EventMessageService} from "../../services/event-message.service";
import { LocalStorageService } from 'src/app/services/local-storage.service';
import { environment } from 'src/environments/environment';
import { Location } from '@angular/common';
import { availableFilters, searchCategoriesConfig } from 'src/app/data/availableFilters';
import { Category } from 'src/app/models/interfaces';
import { iconForCategory } from 'src/app/data/categoryIcons';
import { PageQuery, PageResult, PaginatedList } from 'src/app/models/paginated-list';

type ToolbarFilter = {
  key: string;
  label: string;
  source: 'configured' | 'categoryRoot';
  rootName?: string;
  options: Category[];
  selectedIds: string[];
  open: boolean;
  dropTop?: number | null;
};

type OrganizationDetailsMode = 'catalog' | 'organization';
type ContactMediumKind = 'email' | 'phone' | 'address' | 'website';
const CONTACT_MEDIUM_KIND_ORDER: ContactMediumKind[] = ['email', 'phone', 'address'];

interface DisplayContactMedium {
  kind: ContactMediumKind;
  title: string;
  titleKey: string;
  value: string;
  href?: string;
}

@Component({
  selector: 'app-organization-details',
  templateUrl: './organization-details.component.html',
  styleUrl: './organization-details.component.css'
})
export class OrganizationDetailsComponent implements OnInit, AfterViewInit, OnDestroy {

  id:any;
  mode: OrganizationDetailsMode = 'organization';
  notFound = false;
  orgInfo:any;
  logo:any=undefined;
  readonly DEFAULT_LOGO = 'assets/images/Dome-Marketplace.svg';
  get isDefaultLogo(): boolean { return this.logo === this.DEFAULT_LOGO; }
  get contactMediums(): DisplayContactMedium[] { return this.buildContactMediums(this.orgInfo?.contactMedium); }
  get supportContacts(): DisplayContactMedium[] {
    const contacts = this.contactMediums;
    return this.website
      ? [...contacts, { kind: 'website', title: '', titleKey: 'ORGANIZATION._site', value: this.website, href: this.website }]
      : contacts;
  }
  get hasContact(): boolean { return this.supportContacts.length > 0; }
  get contactCount(): number { return this.supportContacts.length; }
  description:any=undefined;
  website:any;
  country:any;
  email:string='';
  phone:string='';
  address:string='';
  sovereigntyScore:string='';
  sovereigntySeal:string='';
  protected readonly iconForCategory = iconForCategory;

  serviceSearch = new FormControl();
  serviceKeywords: string | undefined;
  searchEnabled = environment.SEARCH_ENABLED;
  toolbarFilters: ToolbarFilter[] = [];

  readonly servicesPager = new PaginatedList<any>({
    pageSize: this.servicePageSize,
    fetch: query => this.fetchServicesPage(query),
    enrich: items => this.api.getProductsDetails(items)
  });
  /** Filters of the current pager pass, fixed at reset so prefetches use the same query. */
  private serviceQuery: { mode: OrganizationDetailsMode; id: string; keywords?: string; categories: Category[] } | null = null;
  get services(): any[] { return this.sortServices(this.servicesPager.items()); }
  get servicesLoading(): boolean { return this.servicesPager.loading(); }
  /** The API total when known, otherwise the offers loaded so far. */
  get serviceCount(): number { return this.servicesPager.total() ?? this.servicesPager.items().length; }
  get servicesCount(): number { return this.serviceCount; }
  rootCategories: Category[] = [];
  activeCategoryName: string | null = null;
  activeCategoryId: string | null = null;
  showCategoryDropdown = false;
  showSummaryBar = false;
  @ViewChild('providerHero') providerHero?: ElementRef<HTMLElement>;
  @ViewChild('summaryBar') summaryBar?: ElementRef<HTMLElement>;
  @ViewChild('servicesSection') servicesSection?: ElementRef<HTMLElement>;
  @ViewChild('descPara') descPara?: ElementRef<HTMLElement>;
  descTruncated = false;
  showDescModal = false;
  showCategoriesOverlay = false;
  private overlaySnapshot: Category[] = [];
  get selectedCategoryCount(): number {
    const raw = this.localStorage.getObject('selected_categories');
    return Array.isArray(raw) ? raw.length : 0;
  }
  private readonly HEADER_HEIGHT = 88;
  serviceSort: 'relevance' | 'name' | 'date' = 'relevance';
  showServiceSort = false;
  serviceSortOptions: { value: 'relevance' | 'name' | 'date'; label: string }[] = [
    { value: 'relevance', label: 'ORGANIZATION._sort_relevance' },
    { value: 'name',      label: 'ORGANIZATION._sort_name' },
    { value: 'date',      label: 'ORGANIZATION._sort_date' },
  ];
  get serviceSortLabel() { return this.serviceSortOptions.find(o => o.value === this.serviceSort)?.label ?? ''; }
  private get servicePageSize(): number {
    return environment.PRODUCT_LIMIT;
  }

  private destroy$ = new Subject<void>();

  constructor(
    private cdr: ChangeDetectorRef,
    private route: ActivatedRoute,
    private router: Router,
    private elementRef: ElementRef,
    private localStorage: LocalStorageService,
    private eventMessage: EventMessageService,
    private accService: AccountServiceService,
    private location: Location,
    private api: ApiServiceService,
    private renderer: Renderer2
  ) {
    this.eventMessage.messages$.pipe(takeUntil(this.destroy$)).subscribe(ev => {
      if (ev.type === 'FiltersCommitted') {
        this.reloadServices();
        this.cdr.detectChanges();
      }
    });
  }

  ngOnInit(): void {
    this.serviceSearch.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(v => { if (!v) { this.serviceKeywords = undefined; this.reloadServices(); } });
    this.route.paramMap.pipe(takeUntil(this.destroy$)).subscribe(params => {
      this.id = params.get('id');
      this.mode = this.route.snapshot.data['mode'] === 'catalog' ? 'catalog' : 'organization';
      this.resetPageState();
      this.loadPage();
    });
  }

  private resetPageState(): void {
    this.notFound = false;
    this.orgInfo = undefined;
    this.logo = undefined;
    this.description = undefined;
    this.website = undefined;
    this.country = undefined;
    this.email = '';
    this.phone = '';
    this.address = '';
    this.sovereigntyScore = '';
    this.sovereigntySeal = '';
    this.serviceQuery = null;
    this.servicesPager.clear();
    this.activeCategoryName = null;
    this.activeCategoryId = null;
    this.showCategoryDropdown = false;
    this.showSummaryBar = false;
    this.descTruncated = false;
    this.showDescModal = false;
    this.showCategoriesOverlay = false;
    this.serviceKeywords = undefined;
    this.serviceSearch.reset(undefined, { emitEvent: false });
    this.localStorage.setObject('selected_categories', []);
    this.initToolbarFilters();
  }

  private loadPage(): void {
    if (this.mode === 'catalog') {
      this.loadCatalogPage();
    } else {
      this.loadOrganizationPage();
    }
  }

  private async loadCatalogPage(): Promise<void> {
    const catalogId = this.id;
    const requestKey = this.currentRequestKey();
    let owner: any;
    try {
      const catalog = await this.api.getCatalog(catalogId);
      if (this.currentRequestKey() !== requestKey) { return; }
      const parties: any[] = catalog?.relatedParty ?? [];
      owner = parties.find((p: any) => p?.role === environment.SELLER_ROLE)
        ?? parties.find((p: any) => p?.id && String(p.id).includes('organization'));
    } catch (err) {
      console.warn('Catalog unavailable:', err);
    }
    if (this.currentRequestKey() !== requestKey) { return; }
    if (!owner?.id) {
      this.notFound = true;
      return;
    }
    await this.loadOwnerInfo(owner.id, requestKey);
    if (this.currentRequestKey() !== requestKey) { return; }
    await this.loadServices();
    if (this.currentRequestKey() !== requestKey) { return; }
    this.loadRootCategories();
  }

  private async loadOrganizationPage(): Promise<void> {
    const orgId = this.id;
    const requestKey = this.currentRequestKey();

    if (!orgId) {
      this.notFound = true;
      return;
    }

    await this.loadOwnerInfo(orgId, requestKey);
    if (this.currentRequestKey() !== requestKey || this.notFound) { return; }
    await this.loadServices();
    if (this.currentRequestKey() !== requestKey) { return; }
    this.loadRootCategories();
  }

  private currentRequestKey(): string {
    return `${this.mode}:${this.id ?? ''}`;
  }

  private loadOwnerInfo(ownerId: string, requestKey: string): Promise<void> {
    return this.accService.getOrgInfo(ownerId).then(org => {
      if (this.currentRequestKey() !== requestKey) { return; }
      this.orgInfo=org;
      console.log(this.orgInfo)
      const chars = this.orgInfo?.partyCharacteristic ?? [];
      for(let i=0; i<chars.length;i++){
        if(chars[i].name=='logo'){
          this.logo=chars[i].value
        }
        if(chars[i].name=='website'){
          this.website=chars[i].value
        }
        if(chars[i].name=='description'){
          this.description=chars[i].value
        }
        if(environment.SOVEREIGNTY_ASSESSMENT_ENABLED === true && chars[i].name=='sovereigntyAssessment' && chars[i].value?.score && chars[i].value.public !== false){
          this.sovereigntyScore=chars[i].value.score
          this.sovereigntySeal=chars[i].value.seal ?? ''
        }
      }
      if (!this.logo) {
        this.logo = this.DEFAULT_LOGO;
      }
      this.email = ''; this.phone = ''; this.address = ''; this.country = '';
      for (const m of (org?.contactMedium ?? [])) {
        const c = m?.characteristic ?? {};
        if (m?.mediumType === 'Email') this.email = c.emailAddress ?? '';
        if (m?.mediumType === 'TelephoneNumber' || m?.mediumType === 'Phone') this.phone = c.phoneNumber ?? this.phone;
        if (m?.mediumType === 'PostalAddress') {
          this.country = c.country ?? '';
          this.address = [c.street1, [c.postCode, c.city].filter(Boolean).join(' '), c.stateOrProvince, c.country].filter(Boolean).join(', ');
        }
      }
      this.cdr.detectChanges();
      setTimeout(() => {
        const el = this.descPara?.nativeElement;
        this.descTruncated = !!el && el.scrollHeight > el.clientHeight + 1;
        this.cdr.detectChanges();
      });
    }).catch(err => {
      if (this.currentRequestKey() !== requestKey) { return; }
      console.warn('Organization unavailable:', err);
      this.notFound = true;
    })
  }

  private buildContactMediums(contactMedium: any[] | undefined): DisplayContactMedium[] {
    if (!Array.isArray(contactMedium)) return [];

    const grouped = new Map<ContactMediumKind, DisplayContactMedium[]>(
      CONTACT_MEDIUM_KIND_ORDER.map(kind => [kind, []])
    );

    for (const medium of contactMedium) {
      const displayMedium = this.toDisplayContactMedium(medium);
      if (!displayMedium) { continue; }
      grouped.get(displayMedium.kind)?.push(displayMedium);
    }

    return CONTACT_MEDIUM_KIND_ORDER.flatMap(kind => grouped.get(kind) ?? []);
  }

  private toDisplayContactMedium(medium: any): DisplayContactMedium | null {
    const characteristic = medium?.characteristic ?? {};
    const contactType = characteristic?.contactType;
    const title = typeof contactType === 'string' ? contactType.trim() : '';

    if (medium?.mediumType === 'Email') {
      const value = characteristic?.emailAddress ?? '';
      return value ? { kind: 'email', title, titleKey: 'ORGANIZATION._contact_mail', value, href: `mailto:${value}` } : null;
    }

    if (medium?.mediumType === 'TelephoneNumber' || medium?.mediumType === 'Phone') {
      const value = characteristic?.phoneNumber ?? '';
      return value ? { kind: 'phone', title, titleKey: 'ORGANIZATION._phone', value } : null;
    }

    if (medium?.mediumType === 'PostalAddress') {
      const value = [
        characteristic?.street1,
        [characteristic?.postCode, characteristic?.city].filter(Boolean).join(' '),
        characteristic?.stateOrProvince,
        characteristic?.country
      ].filter(Boolean).join(', ');
      return value ? { kind: 'address', title, titleKey: 'ORGANIZATION._address', value } : null;
    }

    return null;
  }

  ngAfterViewInit(): void {
    const el = this.summaryBar?.nativeElement;
    const nav = document.querySelector('bae-header nav');
    if (el && nav) {
      this.renderer.appendChild(nav, el);
    }
  }

  ngOnDestroy(): void {
    const el = this.summaryBar?.nativeElement;
    if (el?.parentNode) {
      el.parentNode.removeChild(el);
    }
    const stored = this.localStorage.getObject('selected_categories') as Category[] || [];
    for (const f of (Array.isArray(stored) ? stored : [])) {
      this.localStorage.removeCategoryFilter(f);
      this.eventMessage.emitRemovedFilter(f);
    }
    this.destroy$.next();
    this.destroy$.complete();
  }

  back(){
    this.location.back();
  }

  openDescModal(event: Event){
    event.stopPropagation();
    this.showDescModal = true;
  }

  openCategoriesOverlay(event: Event): void {
    event.stopPropagation();
    const raw = this.localStorage.getObject('selected_categories');
    this.overlaySnapshot = Array.isArray(raw) ? [...raw] : [];
    this.showCategoriesOverlay = true;
  }

  clearOverlayCategories(): void {
    const raw = this.localStorage.getObject('selected_categories');
    for (const f of (Array.isArray(raw) ? raw : []) as Category[]) {
      this.localStorage.removeCategoryFilter(f);
      this.eventMessage.emitRemovedFilter(f);
    }
    this.eventMessage.emitFiltersCommitted();
  }

  applyCategoriesOverlay(): void {
    this.showCategoriesOverlay = false;
  }

  cancelCategoriesOverlay(): void {
    const raw = this.localStorage.getObject('selected_categories');
    const current: Category[] = Array.isArray(raw) ? raw : [];
    const snapIds = new Set(this.overlaySnapshot.map(c => c?.id).filter(Boolean));
    const currIds = new Set(current.map(c => c?.id).filter(Boolean));
    for (const f of current) {
      if (f?.id && !snapIds.has(f.id)) { this.localStorage.removeCategoryFilter(f); this.eventMessage.emitRemovedFilter(f); }
    }
    for (const f of this.overlaySnapshot) {
      if (f?.id && !currIds.has(f.id)) { this.localStorage.addCategoryFilter(f); this.eventMessage.emitAddedFilter(f); }
    }
    this.showCategoriesOverlay = false;
    this.eventMessage.emitFiltersCommitted();
  }

  closeDescModal(){
    this.showDescModal = false;
  }

  browseServices(){
    const target = this.servicesSection?.nativeElement;
    if (!target) { return; }
    const barHeight = this.summaryBar?.nativeElement?.offsetHeight ?? 0;
    const offset = this.HEADER_HEIGHT + barHeight;
    const y = target.getBoundingClientRect().top + window.scrollY - offset;
    window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
  }

  private initToolbarFilters(): void {
    this.toolbarFilters = availableFilters.map(filter => ({
      key: filter.name,
      label: filter.label ?? filter.name,
      source: filter.source ?? 'configured',
      rootName: filter.rootName,
      options: (filter.source ?? 'configured') === 'configured'
        ? (filter.children ?? []).map(child => ({ id: `${filter.name}::${child.name}`, name: child.label ?? child.name }))
        : [],
      selectedIds: [],
      open: false,
    }));
  }

  toggleToolbarFilterDropdown(filter: ToolbarFilter, event: Event): void {
    event.stopPropagation();
    const willOpen = !filter.open;
    for (const f of this.toolbarFilters) f.open = false;
    filter.dropTop = window.innerWidth < 640
      ? Math.round((event.currentTarget as HTMLElement).getBoundingClientRect().bottom)
      : null;
    filter.open = willOpen;
  }

  filterServices(): void {
    this.serviceKeywords = this.serviceSearch.value || undefined;
    this.reloadServices();
  }

  clearServiceFilters(): void {
    for (const f of this.toolbarFilters) { f.selectedIds = []; f.open = false; }
    this.serviceKeywords = undefined;
    this.serviceSearch.reset();
    this.reloadServices();
  }

  private async loadRootCategories(): Promise<void> {
    try {
      const roots = await this.api.getDefaultCategories();
      const list = Array.isArray(roots) ? roots : [];
      let primaryCategories: Category[] = [];
      if (searchCategoriesConfig.primaryCategoriesMode === 'catalogFirstLevel') {
        primaryCategories = list;
      } else {
        const primaryRoot = list.find((c: any) => c?.name === searchCategoriesConfig.primaryRootName);
        if (primaryRoot?.id) {
          const children = await this.api.getCategoriesByParentId(primaryRoot.id).catch(() => []);
          primaryCategories = Array.isArray(children) ? children : [];
        }
      }
      await Promise.all(
        this.toolbarFilters
          .filter(f => f.source === 'categoryRoot')
          .map(async f => {
            const root = list.find((c: any) => c?.name === f.rootName);
            const children = root?.id ? await this.api.getCategoriesByParentId(root.id).catch(() => []) : [];
            f.options = Array.isArray(children) ? children : [];
          })
      );
      this.rootCategories = primaryCategories;
    } catch {
      this.rootCategories = [];
    }
  }

  isToolbarOptionSelected(filter: ToolbarFilter, option: Category): boolean {
    return !!option?.id && filter.selectedIds.includes(option.id);
  }

  toggleToolbarOption(filter: ToolbarFilter, option: Category, event: Event): void {
    event.stopPropagation();
    if (!option?.id) return;
    const idx = filter.selectedIds.indexOf(option.id);
    if (idx > -1) filter.selectedIds.splice(idx, 1);
    else filter.selectedIds.push(option.id);
    this.reloadServices();
  }

  clearToolbarFilterSelection(filter: ToolbarFilter, event: Event): void {
    event.stopPropagation();
    filter.selectedIds = [];
    this.reloadServices();
  }

  toggleCategoryDropdown(event: Event): void {
    event.stopPropagation();
    this.showCategoryDropdown = !this.showCategoryDropdown;
    for (const f of this.toolbarFilters) f.open = false;
    this.showServiceSort = false;
  }

  async selectCategory(cat: Category | null): Promise<void> {
    const raw = this.localStorage.getObject('selected_categories');
    const storedFilters: Category[] = Array.isArray(raw) ? raw : [];
    for (const f of storedFilters) {
      this.localStorage.removeCategoryFilter(f);
      this.eventMessage.emitRemovedFilter(f);
    }
    if (cat) {
      this.activeCategoryName = cat.name ?? null;
      this.activeCategoryId = cat.id ?? null;
      if (cat.id) {
        const children = await this.api.getCategoriesByParentId(cat.id).catch(() => []);
        const childList: Category[] = Array.isArray(children) ? children : [];
        for (const child of childList) {
          if (!child?.id) continue;
          this.localStorage.addCategoryFilter(child);
          this.eventMessage.emitAddedFilter(child);
        }
      }
    } else {
      this.activeCategoryName = null;
      this.activeCategoryId = null;
    }
    this.showCategoryDropdown = false;
    this.eventMessage.emitFiltersCommitted();
  }

  get categoryFilterCatalogId(): string | undefined {
    return this.mode === 'catalog' ? this.id : undefined;
  }

  private reloadServices(): void {
    if (!this.id) { return; }
    void this.loadServices();
  }

  private async loadServices(): Promise<void> {
    this.serviceQuery = {
      mode: this.mode,
      id: this.id,
      keywords: this.serviceKeywords,
      categories: this.getSelectedServiceFilters()
    };
    await this.servicesPager.reset();
    this.cdr.detectChanges();
  }

  private fetchServicesPage(query: PageQuery): Promise<PageResult<any>> {
    const serviceQuery = this.serviceQuery;
    if (!serviceQuery?.id) {
      return Promise.resolve({ items: [] });
    }
    const pageQuery = {
      offset: query.offset,
      limit: query.limit,
      keywords: serviceQuery.keywords,
      categories: serviceQuery.categories
    };
    return serviceQuery.mode === 'catalog'
      ? this.api.getCatalogProductsPage(serviceQuery.id, pageQuery)
      : this.api.getOwnerProductsPage(serviceQuery.id, pageQuery);
  }

  private getSelectedServiceFilters(): Category[] {
    const selected: Category[] = [];
    const byId = new Set<string>();
    const stored = this.localStorage.getObject('selected_categories') as Category[] || [];

    const add = (cat: Category | undefined) => {
      if (!cat?.id || byId.has(cat.id)) { return; }
      byId.add(cat.id);
      selected.push(cat);
    };

    for (const cat of (Array.isArray(stored) ? stored : [])) {
      add(cat);
    }

    for (const filter of this.toolbarFilters) {
      for (const id of filter.selectedIds) {
        const option = filter.options.find(opt => opt.id === id);
        add(option);
      }
    }

    return selected;
  }

  private sortServices(items: any[]): any[] {
    if (this.serviceSort === 'name') {
      return [...items].sort((a, b) => (a?.name ?? '').localeCompare(b?.name ?? ''));
    }
    if (this.serviceSort === 'date') {
      return [...items].sort((a, b) => this.serviceDate(b) - this.serviceDate(a));
    }
    return items;
  }

  private serviceDate(o: any): number {
    const d = o?.validFor?.startDateTime || o?.lastUpdate;
    return d ? new Date(d).getTime() : 0;
  }

  toggleServiceSort(event: Event): void {
    event.stopPropagation();
    this.showServiceSort = !this.showServiceSort;
  }

  selectServiceSort(v: 'relevance' | 'name' | 'date', event: Event): void {
    event.stopPropagation();
    this.serviceSort = v;
    this.showServiceSort = false;
  }

  @HostListener('window:scroll') onScroll(): void {
    const bottom = this.providerHero?.nativeElement.getBoundingClientRect().bottom;
    const next = bottom !== undefined && bottom <= this.HEADER_HEIGHT;
    if (next !== this.showSummaryBar) {
      this.showSummaryBar = next;
      this.cdr.detectChanges();
    }
  }

  @HostListener('document:click') onDocClick(): void {
    let changed = false;
    if (this.toolbarFilters.some(f => f.open)) { for (const f of this.toolbarFilters) f.open = false; changed = true; }
    if (this.showServiceSort) { this.showServiceSort = false; changed = true; }
    if (this.showCategoryDropdown) { this.showCategoryDropdown = false; changed = true; }
    if (changed) this.cdr.detectChanges();
  }

  hasLongWord(str: string | undefined, threshold = 20) {
    if(str){
      return str.split(/\s+/).some(word => word.length > threshold);
    } else {
      return false
    }
  }

}
