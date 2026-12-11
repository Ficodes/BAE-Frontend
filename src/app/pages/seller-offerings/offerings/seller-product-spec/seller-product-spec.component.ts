import { ChangeDetectorRef, Component, HostListener, OnDestroy, OnInit } from '@angular/core';
import { FormControl } from '@angular/forms';
import { Router } from '@angular/router';
import { faIdCard, faSort, faSparkles, faSwatchbook } from "@fortawesome/pro-solid-svg-icons";
import { initFlowbite } from 'flowbite';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { LoginInfo } from 'src/app/models/interfaces';
import { EventMessageService } from "src/app/services/event-message.service";
import { LocalStorageService } from "src/app/services/local-storage.service";
import { PaginationService } from 'src/app/services/pagination.service';
import { ApiServiceService } from 'src/app/services/product-service.service';
import { ProductSpecServiceService } from 'src/app/services/product-spec-service.service';
import { environment } from 'src/environments/environment';
import { TranslateService } from '@ngx-translate/core';
import { formatApiErrorMessage } from 'src/app/shared/error-message/api-error-message';
import { LifecycleStatus, ProviderStats, tabCountsFromProviderStats } from 'src/app/models/provider-stats.model';
import { isProductSpecValidatable } from 'src/app/shared/product-spec/product-spec-completeness';

@Component({
  selector: 'seller-product-spec',
  templateUrl: './seller-product-spec.component.html',
  styleUrl: './seller-product-spec.component.css'
})
export class SellerProductSpecComponent implements OnInit, OnDestroy {
  protected readonly faIdCard = faIdCard;
  protected readonly faSort = faSort;
  protected readonly faSwatchbook = faSwatchbook;
  protected readonly faSparkles = faSparkles;

  searchField = new FormControl();

  prodSpecs: any[] = [];
  nextProdSpecs: any[] = [];
  page: number = 0;
  PROD_SPEC_LIMIT: number = environment.PROD_SPEC_LIMIT;
  loading: boolean = false;
  loading_more: boolean = false;
  page_check: boolean = true;
  filter: any = undefined;
  status: any[] = ['Active'];
  selectedTab: string = 'Draft';
  private validatableCache = new WeakMap<object, boolean>();
  tabStatusMap: { [k: string]: LifecycleStatus[] } = {
    Draft: ['Active'],
    Validated: ['Launched'],
    Deleted: ['Retired', 'Obsolete']
  };
  statusCounts: { [k: string]: number } = { Draft: 0, Validated: 0, Deleted: 0 };
  openMenuIdx: number | null = null;
  deleteConfirmation: any | null = null;
  deleteLoading: boolean = false;
  partyId: any;
  sort: any = undefined;
  isBundle: any = undefined;
  private destroy$ = new Subject<void>();
  private paginationRequestId = 0;

  constructor(
    private router: Router,
    private api: ApiServiceService,
    private prodSpecService: ProductSpecServiceService,
    private cdr: ChangeDetectorRef,
    private localStorage: LocalStorageService,
    private eventMessage: EventMessageService,
    private paginationService: PaginationService,
    private translate: TranslateService
  ) {
    this.eventMessage.messages$
      .pipe(takeUntil(this.destroy$))
      .subscribe(ev => {
        if (ev.type === 'ChangedSession') {
          this.initProdSpecs();
        }
        if (ev.type === 'ProviderStatsLoaded') {
          this.applyProviderStats(ev.value as ProviderStats);
        }
      })
  }

  ngOnInit() {
    this.initProdSpecs();
  }

  ngOnDestroy() {
    this.paginationRequestId++;
    this.prodSpecService.resetFilteredPaginationToken();
    this.destroy$.next();
    this.destroy$.complete();
  }

  initProdSpecs() {
    this.loading = true;
    this.prodSpecs = [];
    let aux = this.localStorage.getObject('login_items') as LoginInfo;
    if (aux.logged_as == aux.id) {
      this.partyId = aux.partyId;
    } else {
      let loggedOrg = aux.organizations.find((element: { id: any; }) => element.id == aux.logged_as)
      this.partyId = loggedOrg.partyId
    }

    this.getProdSpecs(false);
    this.loadStatusCounts();
    let input = document.querySelector('[type=search]')
    if (input != undefined) {
      input.addEventListener('input', e => {
        // Easy way to get the value of the element who trigger the current `e` event
        console.log(`Input updated`)
        if (this.searchField.value == '') {
          this.filter = undefined;
          this.getProdSpecs(false);
        }
      });
    }
    initFlowbite();
  }

  ngAfterViewInit() {
    initFlowbite();
  }

  goToCreate() {
    this.eventMessage.emitSellerCreateProductSpec(true);
  }

  goToUpdate(prod: any) {
    this.eventMessage.emitSellerUpdateProductSpec(prod);
  }

  async getProdSpecs(next: boolean) {
    if (next && (this.loading || this.loading_more || !this.page_check)) return;

    if (!next) {
      this.paginationRequestId++;
      this.prodSpecService.resetFilteredPaginationToken();
      this.page = 0;
      this.prodSpecs = [];
      this.nextProdSpecs = [];
      this.page_check = false;
      this.loading_more = false;
      this.loading = true;
    } else {
      this.loading_more = true;
    }

    const requestId = this.paginationRequestId;
    const options = {
      filters: [...this.status],
      partyId: this.partyId,
      sort: this.sort,
      isBundle: this.isBundle,
      stopOnShortPage: this.selectedTab === 'Deleted'
    };

    return this.paginationService.getItemsPaginated(this.page, this.PROD_SPEC_LIMIT, next, this.prodSpecs, this.nextProdSpecs, options,
      (offset: number) => requestId === this.paginationRequestId
        ? this.prodSpecService.getProdSpecByUser(offset, options.filters, options.partyId, options.sort, options.isBundle, options.stopOnShortPage)
        : Promise.resolve([])).then(data => {
      if (requestId !== this.paginationRequestId) return;
      this.page_check = data.page_check;
      this.prodSpecs = data.items;
      this.nextProdSpecs = data.nextItems;
      this.page = data.page;
      this.loading = false;
      this.loading_more = false;
    });
  }

  async next() {
    await this.getProdSpecs(true);
  }

  filterInventoryByKeywords() {

  }

  onStateFilterChange(filter: string) {
    const index = this.status.findIndex(item => item === filter);
    if (index !== -1) {
      this.status.splice(index, 1);
    } else {
      this.status.push(filter)
    }
    this.getProdSpecs(false);
  }

  selectTab(tab: string) {
    if (tab === this.selectedTab) return;
    this.selectedTab = tab;
    this.status = [...this.tabStatusMap[tab]];
    this.page = 0;
    this.getProdSpecs(false);
  }

  loadStatusCounts() {
    this.applyProviderStats((this.eventMessage as any).getLatestProviderStats?.() ?? null);
  }

  private applyProviderStats(stats: ProviderStats | null): void {
    this.statusCounts = tabCountsFromProviderStats(stats, 'productSpecification', this.tabStatusMap);
    this.cdr.detectChanges();
  }

  toggleMenu(idx: number, event: Event) {
    event.stopPropagation();
    this.openMenuIdx = this.openMenuIdx === idx ? null : idx;
  }

  @HostListener('document:click')
  onDocClick() {
    if (this.openMenuIdx !== null) {
      this.openMenuIdx = null;
      this.cdr.detectChanges();
    }
  }

  rowStatusBadge(prod: any): { text: string, bg: string, color: string } {
    if (prod?.lifecycleStatus === 'Launched') {
      return { text: 'Validated', bg: 'rgb(var(--theme-status-success-bg))', color: 'rgb(var(--theme-status-success-text))' };
    }
    if (prod?.lifecycleStatus === 'Retired' || prod?.lifecycleStatus === 'Obsolete') {
      return { text: 'Deleted', bg: 'rgb(var(--theme-status-danger-bg))', color: 'rgb(var(--theme-status-danger-text))' };
    }
    if (this.canValidateProd(prod)) {
      return { text: 'Ready to be validated', bg: 'rgb(var(--theme-status-ready-bg))', color: 'rgb(var(--theme-status-ready-text))' };
    }
    return { text: 'Not completed', bg: 'rgb(var(--theme-status-warning-bg))', color: 'rgb(var(--theme-status-warning-text))' };
  }

  /** An Active spec can be validated once its mandatory information is saved. */
  canValidateProd(prod: any): boolean {
    if (prod?.lifecycleStatus !== 'Active') return false;
    // The check parses the description, and the template calls it several
    // times per row on each change detection, so cache it per spec object.
    let validatable = this.validatableCache.get(prod);
    if (validatable === undefined) {
      validatable = isProductSpecValidatable(prod);
      this.validatableCache.set(prod, validatable);
    }
    return validatable;
  }

  validateProd(prod: any) {
    if (!prod?.id || !this.canValidateProd(prod)) return;
    this.prodSpecService.updateProdSpec({ lifecycleStatus: 'Launched' }, prod.id).subscribe({
      next: () => {
        this.openMenuIdx = null;
          this.eventMessage.emitSpecCreated(this.translate.instant('CREATE_PROD_SPEC._validate_success'));
          this.eventMessage.emitProviderStatsTransition({
            entity: 'productSpecification',
            previousLifecycleStatus: prod.lifecycleStatus as LifecycleStatus,
            nextLifecycleStatus: 'Launched'
          });
          this.getProdSpecs(false);
          this.loadStatusCounts();
        },
      error: (error: any) => {
        this.openMenuIdx = null;
        this.eventMessage.emitSpecCreated(
          formatApiErrorMessage(this.translate, 'CREATE_PROD_SPEC._validate_error', error),
          'error'
        );
      }
    });
  }

  deleteProd(prod: any) {
    if (!prod?.id) return;
    this.openMenuIdx = null;
    this.deleteConfirmation = prod;
  }

  cancelDeleteProd(): void {
    if (this.deleteLoading) return;
    this.deleteConfirmation = null;
  }

  confirmDeleteProd(): void {
    if (!this.deleteConfirmation || this.deleteLoading) return;
    const prod = this.deleteConfirmation;
    this.deleteLoading = true;
    this.performDeleteProd(prod);
  }

  get deleteProdName(): string {
    return this.deleteConfirmation?.name || '';
  }

  private clearDeleteConfirmation(): void {
    this.deleteLoading = false;
    this.deleteConfirmation = null;
  }

  /** Drafts (Active) are deleted permanently; other states are only marked as deleted. */
  get deleteIsPermanent(): boolean {
    return this.deleteConfirmation?.lifecycleStatus === 'Active';
  }

  private performDeleteProd(prod: any) {
    const permanent = prod.lifecycleStatus === 'Active';
    const lifecycleStatus: LifecycleStatus | null = permanent ? null : 'Retired';
    const onSuccess = () => {
      this.clearDeleteConfirmation();
      this.eventMessage.emitSpecCreated(this.translate.instant(permanent
        ? 'OFFERINGS._product_spec_delete_permanent_success'
        : 'OFFERINGS._product_spec_delete_success'));
      this.eventMessage.emitProviderStatsTransition({
        entity: 'productSpecification',
        previousLifecycleStatus: prod.lifecycleStatus as LifecycleStatus,
        nextLifecycleStatus: lifecycleStatus
      });
      this.getProdSpecs(false);
      this.loadStatusCounts();
    };
    const onError = (err: any) => {
      this.clearDeleteConfirmation();
      console.error('Prod spec delete failed', err);
      this.eventMessage.emitSpecCreated(
        formatApiErrorMessage(this.translate, permanent
          ? 'OFFERINGS._product_spec_delete_permanent_error'
          : 'OFFERINGS._product_spec_delete_error', err),
        'error'
      );
    };
    const request$ = permanent
      ? this.prodSpecService.deleteProdSpec(prod.id)
      : this.prodSpecService.updateProdSpec({ lifecycleStatus }, prod.id);
    request$.subscribe({
      next: onSuccess,
      error: onError
    });
  }

  onSortChange(event: any) {
    if (event.target.value == 'name') {
      this.sort = 'name'
    } else {
      this.sort = undefined
    }
    this.getProdSpecs(false);
  }

  onTypeChange(event: any) {
    if (event.target.value == 'simple') {
      this.isBundle = false
    } else if (event.target.value == 'bundle') {
      this.isBundle = true
    } else {
      this.isBundle = undefined
    }
    this.getProdSpecs(false);
  }

  hasLongWord(str: string | undefined, threshold = 20) {
    if (str) {
      return str.split(/\s+/).some(word => word.length > threshold);
    } else {
      return false
    }
  }
}
