import { Component, OnInit, ChangeDetectorRef, OnDestroy, HostListener } from '@angular/core';
import { Router } from '@angular/router';
import { FormControl } from '@angular/forms';
import {components} from "src/app/models/product-catalog";
import { environment } from 'src/environments/environment';
import { ApiServiceService } from 'src/app/services/product-service.service';
import { PaginationService } from 'src/app/services/pagination.service';
import {LocalStorageService} from "src/app/services/local-storage.service";
import { LoginInfo } from 'src/app/models/interfaces';
import {EventMessageService} from "src/app/services/event-message.service";
import { initFlowbite } from 'flowbite';
import { PriceServiceService } from 'src/app/services/price-service.service';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { TranslateService } from '@ngx-translate/core';
import { formatApiErrorMessage } from 'src/app/shared/error-message/api-error-message';
import { LifecycleStatus, ProviderStats, tabCountsFromProviderStats } from 'src/app/models/provider-stats.model';
import { getLocalLaunchErrors, groupLaunchErrors, LaunchErrorGroup } from 'src/app/models/offering-launch-validation';

type ProductOffering = components['schemas']['ProductOffering'];

@Component({
  selector: 'seller-offer',
  templateUrl: './seller-offer.component.html',
  styleUrl: './seller-offer.component.css'
})
export class SellerOfferComponent implements OnInit, OnDestroy {

  searchField = new FormControl();

  offers:any[]=[];
  nextOffers:any[]=[];
  page:number=0;
  PROD_SPEC_LIMIT: number = environment.PROD_SPEC_LIMIT;
  loading: boolean = false;
  loading_more: boolean = false;
  page_check:boolean = true;
  filter:any=undefined;
  status:any[]=['Launched'];
  selectedTab: string = 'Published';
  readonly tabs: string[] = ['Draft', 'Published', 'Retired', 'Deleted'];
  tabStatusMap: { [k: string]: LifecycleStatus[] } = {
    Draft: ['Active'],
    Published: ['Launched'],
    Retired: ['Retired'],
    Deleted: ['Obsolete']
  };
  statusCounts: { [k: string]: number } = { Draft: 0, Published: 0, Retired: 0, Deleted: 0 };
  totalViewsCount: number = 0;
  offersDelta: number = 0;
  publishedDelta: number = 2;
  viewsDelta: number = 18;
  openMenuIdx: number | null = null;
  launchChecks = new Map<string, { loading: boolean; groups: LaunchErrorGroup[] }>();

  get launchValidationEnabled(): boolean {
    return environment.LAUNCH_VALIDATION_ENABLED;
  }

  deleteConfirmation: any | null = null;
  deleteLoading: boolean = false;

  get totalOffersCount(): number {
    return Object.entries(this.statusCounts)
      .filter(([tab]) => tab !== 'Deleted')
      .reduce((sum, [, n]) => sum + (n || 0), 0);
  }
  partyId:any;
  sort:any='name';
  isBundle:any=undefined;
  customMap: Record<string, boolean> = {};
  private destroy$ = new Subject<void>();

  constructor(
    private router: Router,
    private api: ApiServiceService,
    private cdr: ChangeDetectorRef,
    private localStorage: LocalStorageService,
    private eventMessage: EventMessageService,
    private paginationService: PaginationService,
    private priceService: PriceServiceService,
    private translate: TranslateService
  ) {
    this.eventMessage.messages$
    .pipe(takeUntil(this.destroy$))
    .subscribe(ev => {
      if(ev.type === 'ChangedSession') {
        this.initOffers();
      }
      if(ev.type === 'ProviderStatsLoaded') {
        this.applyProviderStats(ev.value as ProviderStats);
      }
    })
  }

  ngOnInit() {
    this.initOffers();
  }

  ngOnDestroy(){
    this.launchChecks = new Map();
    this.destroy$.next();
    this.destroy$.complete();
  }

  initOffers(){
    this.loading=true;
    let aux = this.localStorage.getObject('login_items') as LoginInfo;
    if(aux.logged_as==aux.id){
      this.partyId = aux.partyId;
    } else {
      let loggedOrg = aux.organizations.find((element: { id: any; }) => element.id == aux.logged_as)
      this.partyId = loggedOrg.partyId
    }
    this.offers=[];
    this.nextOffers=[];
    this.getOffers(false);
    this.loadStatusCounts();
    let input = document.querySelector('[type=search]')
    if(input!=undefined){
      input.addEventListener('input', e => {
        if(this.searchField.value==''){
          this.filter=undefined;
          this.getOffers(false);
        }
      });
    }
    initFlowbite();
  }

  ngAfterViewInit(){
    initFlowbite();
  }

  goToCreate(){
    this.eventMessage.emitSellerCreateOffer(true);
  }

  goToUpdate(offer:any){
    this.eventMessage.emitSellerUpdateOffer(offer);
  }

  goToCreateCustom(offer:any){
    this.eventMessage.emitSellerCreateCustomOffer(offer);
  }

  async getOffers(next:boolean){
    this.openMenuIdx = null;
    if(next == false){
      this.launchChecks = new Map();
      this.loading=true;
    }

    let options = {
      "filters": this.status,
      "partyId": this.partyId,
      "sort": this.sort,
      "isBundle": this.isBundle
    }

    const launchChecks = this.launchChecks;
    return this.paginationService.getItemsPaginated(this.page, this.PROD_SPEC_LIMIT, next, this.offers,this.nextOffers, options,
      this.api.getProductOfferByOwner.bind(this.api)).then(async data => {
      if (launchChecks !== this.launchChecks) return;
      this.page_check=data.page_check;
      this.offers=this.sortByName(data.items);
      this.nextOffers=this.sortByName(data.nextItems);
      this.page=data.page;
      this.loading=false;
      this.loading_more=false;

      if (this.launchValidationEnabled) {
        for (const offer of this.offers) {
          if (offer?.id && (offer.lifecycleStatus === 'Active' || offer.lifecycleStatus === 'Retired') && !this.launchChecks.has(offer.id)) {
            void this.checkLaunch(offer);
          }
        }
      }
      this.customMap={}
      for (const offer of this.offers) {
        this.customMap[offer.id] = await this.priceService.isCustomOffering(offer);
      }
    })

  }

  private sortByName(items: any[]): any[] {
    if (!Array.isArray(items)) return items;
    return [...items].sort((a, b) => (a?.name || '').localeCompare(b?.name || ''));
  }

  async next(){
    await this.getOffers(true);
  }

  selectTab(tab: string) {
    if (tab === this.selectedTab) return;
    this.selectedTab = tab;
    this.status = [...this.tabStatusMap[tab]];
    this.page = 0;
    this.getOffers(false);
  }

  loadStatusCounts() {
    this.applyProviderStats((this.eventMessage as any).getLatestProviderStats?.() ?? null);
  }

  private applyProviderStats(stats: ProviderStats | null): void {
    this.statusCounts = tabCountsFromProviderStats(stats, 'productOffering', this.tabStatusMap);
    this.cdr.detectChanges();
  }

  toggleMenu(idx: number, event: Event){
    event.stopPropagation();
    this.openMenuIdx = this.openMenuIdx === idx ? null : idx;
  }

  @HostListener('document:click')
  onDocClick(){
    if(this.openMenuIdx !== null){
      this.openMenuIdx = null;
      this.cdr.detectChanges();
    }
  }

  rowStatusBadge(offer: any): { text: string, bg: string, color: string } {
    if(offer?.lifecycleStatus === 'Launched'){
      return { text: 'Published', bg: 'rgb(var(--theme-status-success-bg))', color: 'rgb(var(--theme-status-success-text))' };
    }
    if(offer?.lifecycleStatus === 'Retired'){
      return { text: 'Unpublished', bg: 'rgb(var(--theme-status-warning-bg))', color: 'rgb(var(--theme-status-warning-text))' };
    }
    if(offer?.lifecycleStatus === 'Obsolete'){
      return { text: 'Archived', bg: 'rgb(var(--theme-status-danger-bg))', color: 'rgb(var(--theme-status-danger-text))' };
    }
    if (this.canPublish(offer)) {
      return { text: 'Ready to be published', bg: 'rgb(var(--theme-status-ready-bg))', color: 'rgb(var(--theme-status-ready-text))' };
    }
    if (this.launchValidationEnabled && this.isOfferComplete(offer)) {
      return { text: 'Draft', bg: 'rgb(var(--theme-status-neutral-bg))', color: 'rgb(var(--theme-status-neutral-text))' };
    }
    return { text: 'Not completed', bg: 'rgb(var(--theme-status-warning-bg))', color: 'rgb(var(--theme-status-warning-text))' };
  }

  isOfferComplete(offer: ProductOffering): boolean {
    return getLocalLaunchErrors(offer).length === 0;
  }

  canPublish(offer: ProductOffering): boolean {
    if (!this.launchValidationEnabled) return this.isOfferComplete(offer);
    const check = offer?.id && this.launchChecks.get(offer.id);
    return !!check && !check.loading && check.groups.length === 0;
  }

  private async checkLaunch(offer: ProductOffering, refreshIcon?: Element): Promise<void> {
    const id = offer.id;
    if (!id) return;
    const previous = this.launchChecks.get(id);
    if (previous?.loading) return;
    const pending = { loading: true, groups: previous?.groups ?? [] };
    this.launchChecks.set(id, pending);

    const turn = refreshIcon && window.matchMedia('(prefers-reduced-motion: no-preference)').matches
      ? refreshIcon.animate(
          { transform: ['rotate(0deg)', 'rotate(360deg)'] },
          { duration: 400, easing: 'ease-out', iterations: 1 }
        )
      : undefined;
    const [result, current] = await Promise.all([
      this.api.checkOfferingLaunch(id).catch(() => null),
      refreshIcon && !this.isOfferComplete(offer) ? this.api.getProductById(id).catch(() => null) : offer,
      turn?.finished.catch(() => undefined)
    ]);
    // A list reload or session change can supersede an in-flight check.
    if (this.launchChecks.get(id) !== pending) return;

    const errors = current?.id === id ? getLocalLaunchErrors(current) : ['launchValidationUnavailable'];
    if (result && Array.isArray(result.errors) && (result.errors.length > 0 || result.canBeLaunched === true)) {
      errors.push(...result.errors);
    } else {
      errors.push('launchValidationUnavailable');
    }
    if (current?.id === id && current !== offer) {
      if (current.lifecycleStatus !== offer.lifecycleStatus) {
        void this.getOffers(false);
        return;
      }
      this.offers = this.offers.map(row => row.id === id ? current : row);
    }
    this.launchChecks.set(id, { loading: false, groups: groupLaunchErrors(errors) });
  }

  async refreshLaunchReasons(
    offer: ProductOffering, dialog: HTMLDialogElement, statusCell: HTMLTableCellElement, icon: Element
  ): Promise<void> {
    await this.checkLaunch(offer, icon);
    if (dialog.isConnected && dialog.open && this.canPublish(offer)) {
      dialog.close();
      this.cdr.detectChanges();
      statusCell.focus();
    }
  }

  private emitApiError(errorKey: string, error: any): void {
    this.eventMessage.emitSpecCreated(
      formatApiErrorMessage(this.translate, errorKey, error),
      'error'
    );
  }

  publishOffer(offer: any){
    if(!offer?.id) return;
    if (!this.canPublish(offer)) {
      if (!this.launchValidationEnabled) {
        this.openMenuIdx = null;
        this.eventMessage.emitSpecCreated(this.translate.instant('OFFERINGS._publish_incomplete_error'), 'error');
      }
      return;
    }
    this.openMenuIdx = null;
    const check = this.launchChecks.get(offer.id);
    this.api.updateProductOffering({ lifecycleStatus: 'Launched' }, offer.id).subscribe({
      next: () => {
        this.eventMessage.emitSpecCreated(this.translate.instant('OFFERINGS._offer_publish_success'));
        this.eventMessage.emitProviderStatsTransition({
          entity: 'productOffering',
          previousLifecycleStatus: offer.lifecycleStatus as LifecycleStatus,
          nextLifecycleStatus: 'Launched'
        });
        this.getOffers(false);
        this.loadStatusCounts();
      },
      error: (error: any) => {
        const errors = error?.error?.errors;
        if (check && this.launchChecks.get(offer.id) === check && error.status === 403 && Array.isArray(errors) && errors.length) {
          this.launchChecks.set(offer.id, { loading: false, groups: groupLaunchErrors(errors) });
        }
        this.emitApiError('OFFERINGS._offer_publish_error', error);
      }
    });
  }

  unpublishOffer(offer: any){
    if(!offer?.id) return;
    this.openMenuIdx = null;
    this.api.updateProductOffering({ lifecycleStatus: 'Retired' }, offer.id).subscribe({
      next: () => {
        this.eventMessage.emitSpecCreated(this.translate.instant('OFFERINGS._offer_unpublish_success'));
        this.eventMessage.emitProviderStatsTransition({
          entity: 'productOffering',
          previousLifecycleStatus: offer.lifecycleStatus as LifecycleStatus,
          nextLifecycleStatus: 'Retired'
        });
        this.getOffers(false);
        this.loadStatusCounts();
      },
      error: (error: any) => {
        this.emitApiError('OFFERINGS._offer_unpublish_error', error);
      }
    });
  }

  duplicateOffer(offer: any){
    if(!offer?.id) return;
    this.openMenuIdx = null;
    const copy: any = {
      name: 'Copy of ' + (offer.name || 'offer'),
      description: offer.description,
      lifecycleStatus: 'Active',
      isBundle: offer.isBundle ?? false,
      version: offer.version,
      place: offer.place ?? [],
      validFor: { startDateTime: new Date().toISOString() },
      category: (offer.category || []).map((c: any) => ({ id: c.id, href: c.href || c.id })),
      productOfferingPrice: (offer.productOfferingPrice || []).map((p: any) => ({ id: p.id, href: p.href || p.id })),
      productOfferingTerm: (offer.productOfferingTerm || []).map((t: any) => ({ name: t.name, description: t.description })),
    };
    if (offer.bundledProductOffering) {
      copy.bundledProductOffering = offer.bundledProductOffering;
    }
    if (offer.productSpecification?.id) {
      copy.productSpecification = {
        id: offer.productSpecification.id,
        href: offer.productSpecification.href || offer.productSpecification.id
      };
    }
    if (Array.isArray(offer.pricingLogicAlgorithm) && offer.pricingLogicAlgorithm.length > 0) {
      copy.pricingLogicAlgorithm = offer.pricingLogicAlgorithm.map((p: any) => ({ name: p.name, plaSpecId: p.plaSpecId }));
    }
    const catalogId = Array.isArray(offer.catalog) && offer.catalog.length > 0 ? offer.catalog[0].id : null;
    this.api.postProductOffering(copy, catalogId).subscribe({
      next: () => {
        this.eventMessage.emitSpecCreated(this.translate.instant('OFFERINGS._offer_duplicate_success'));
        this.eventMessage.emitProviderStatsTransition({
          entity: 'productOffering',
          previousLifecycleStatus: null,
          nextLifecycleStatus: 'Active'
        });
        this.getOffers(false);
        this.loadStatusCounts();
      },
      error: (error: any) => {
        this.emitApiError('OFFERINGS._offer_duplicate_error', error);
      }
    });
  }

  restoreOffer(offer: any){
    if(!offer?.id) return;
    this.openMenuIdx = null;
    const onSuccess = () => {
      this.eventMessage.emitSpecCreated(this.translate.instant('OFFERINGS._offer_restore_success'));
      this.eventMessage.emitProviderStatsTransition({
        entity: 'productOffering',
        previousLifecycleStatus: offer.lifecycleStatus as LifecycleStatus,
        nextLifecycleStatus: 'Active'
      });
      this.getOffers(false);
      this.loadStatusCounts();
    };
    const onError = (err: any) => {
      console.error('Product offer restore failed', err);
      this.emitApiError('OFFERINGS._offer_restore_error', err);
    };
    this.api.updateProductOffering({ lifecycleStatus: 'Retired' }, offer.id).subscribe({
      next: () => {
        this.api.updateProductOffering({ lifecycleStatus: 'Active' }, offer.id).subscribe({
          next: onSuccess,
          error: onError
        });
      },
      error: onError
    });
  }

  cancelDeleteOffer(): void {
    if (this.deleteLoading) return;
    this.deleteConfirmation = null;
  }

  confirmDeleteOffer(): void {
    if (!this.deleteConfirmation || this.deleteLoading) return;
    const offer = this.deleteConfirmation;
    this.deleteLoading = true;
    this.performDeleteOffer(offer);
  }

  /** Drafts (Active) are deleted permanently; other states are archived. */
  get deleteIsPermanent(): boolean {
    return this.deleteConfirmation?.lifecycleStatus === 'Active';
  }

  get deleteOfferTitleKey(): string {
    return this.deleteIsPermanent ? 'OFFERINGS._delete_offer_permanent_title' : 'OFFERINGS._delete_offer_title';
  }

  get deleteOfferDescriptionKey(): string {
    return this.deleteIsPermanent ? 'OFFERINGS._delete_offer_permanent_desc' : 'OFFERINGS._delete_offer_desc';
  }

  get deleteOfferConfirmKey(): string {
    return this.deleteIsPermanent ? 'OFFERINGS._delete_permanently' : 'OFFERINGS._delete';
  }

  get deleteOfferName(): string {
    return this.deleteConfirmation?.name || '';
  }

  private clearDeleteConfirmation(): void {
    this.deleteLoading = false;
    this.deleteConfirmation = null;
  }

  deleteOffer(offer: any){
    if(!offer?.id) return;
    this.openMenuIdx = null;
    this.deleteConfirmation = offer;
  }

  private performDeleteOffer(offer: any){
    const permanent = offer.lifecycleStatus === 'Active';
    const onSuccess = () => {
      this.clearDeleteConfirmation();
      this.eventMessage.emitSpecCreated(this.translate.instant(permanent
        ? 'OFFERINGS._offer_delete_permanent_success'
        : 'OFFERINGS._offer_delete_success'));
      this.eventMessage.emitProviderStatsTransition({
        entity: 'productOffering',
        previousLifecycleStatus: offer.lifecycleStatus as LifecycleStatus,
        nextLifecycleStatus: permanent ? null : 'Obsolete'
      });
      this.getOffers(false);
      this.loadStatusCounts();
    };
    const onError = (err: any) => {
      this.clearDeleteConfirmation();
      console.error('Product offer delete failed', err);
      this.emitApiError(permanent ? 'OFFERINGS._offer_delete_permanent_error' : 'OFFERINGS._offer_delete_error', err);
    };
    if(permanent){
      // The backend also deletes the price plans of the offer
      this.api.deleteProductOffering(offer.id).subscribe({
        next: onSuccess,
        error: onError
      });
    } else if(offer.lifecycleStatus === 'Launched'){
      this.api.updateProductOffering({ lifecycleStatus: 'Retired' }, offer.id).subscribe({
        next: () => {
          this.api.updateProductOffering({ lifecycleStatus: 'Obsolete' }, offer.id).subscribe({
            next: onSuccess,
            error: onError
          });
        },
        error: onError
      });
    } else {
      this.api.updateProductOffering({ lifecycleStatus: 'Obsolete' }, offer.id).subscribe({
        next: onSuccess,
        error: onError
      });
    }
  }

  onStateFilterChange(filter:string){
    const index = this.status.findIndex(item => item === filter);
    if (index !== -1) {
      this.status.splice(index, 1);
    } else {
      this.status.push(filter)
    }
    this.getOffers(false);
  }

  onSortChange(event: any) {
    if(event.target.value=='name'){
      this.sort='name'
    }else{
      this.sort=undefined
    }
    this.getOffers(false);
  }

  onTypeChange(event: any) {
    if(event.target.value=='simple'){
      this.isBundle=false
    }else if (event.target.value=='bundle'){
      this.isBundle=true
    }else{
      this.isBundle=undefined
    }
    this.getOffers(false);
  }


  filterInventoryByKeywords(){

  }

  hasLongWord(str: string | undefined, threshold = 20) {
    if(str){
      return str.split(/\s+/).some(word => word.length > threshold);
    } else {
      return false
    }
  }

}
