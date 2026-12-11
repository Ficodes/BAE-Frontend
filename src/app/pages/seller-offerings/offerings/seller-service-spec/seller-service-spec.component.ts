import { Component, OnInit, ChangeDetectorRef, OnDestroy, HostListener } from '@angular/core';
import { Router } from '@angular/router';
import { FormControl } from '@angular/forms';
import {faIdCard, faSort, faSwatchbook} from "@fortawesome/pro-solid-svg-icons";
import {components} from "src/app/models/product-catalog";
import { environment } from 'src/environments/environment';
import { ApiServiceService } from 'src/app/services/product-service.service';
import { ServiceSpecServiceService } from 'src/app/services/service-spec-service.service';
import { PaginationService } from 'src/app/services/pagination.service';
import {LocalStorageService} from "src/app/services/local-storage.service";
import {EventMessageService} from "src/app/services/event-message.service";
import { LoginInfo } from 'src/app/models/interfaces';
import { initFlowbite } from 'flowbite';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { TranslateService } from '@ngx-translate/core';
import { formatApiErrorMessage } from 'src/app/shared/error-message/api-error-message';
import { LifecycleStatus, ProviderStats, tabCountsFromProviderStats } from 'src/app/models/provider-stats.model';

@Component({
  selector: 'seller-service-spec',
  templateUrl: './seller-service-spec.component.html',
  styleUrl: './seller-service-spec.component.css'
})
export class SellerServiceSpecComponent implements OnInit, OnDestroy {
  protected readonly faIdCard = faIdCard;
  protected readonly faSort = faSort;
  protected readonly faSwatchbook = faSwatchbook;

  searchField = new FormControl();

  servSpecs:any[]=[];
  nextServSpecs:any[]=[];
  page:number=0;
  SERV_SPEC_LIMIT: number = environment.SERV_SPEC_LIMIT;
  loading: boolean = false;
  loading_more: boolean = false;
  page_check:boolean = true;
  filter:any=undefined;
  status:any[]=['Active'];
  selectedTab: string = 'Draft';
  tabStatusMap: { [k: string]: LifecycleStatus[] } = {
    Draft: ['Active'],
    Validated: ['Launched'],
    Deleted: ['Retired', 'Obsolete']
  };
  statusCounts: { [k: string]: number } = { Draft: 0, Validated: 0, Deleted: 0 };
  openMenuIdx: number | null = null;
  deleteConfirmation: any | null = null;
  deleteLoading: boolean = false;
  partyId:any;
  sort:any=undefined;
  private destroy$ = new Subject<void>();
  private paginationRequestId = 0;

  constructor(
    private router: Router,
    private api: ApiServiceService,
    private servSpecService: ServiceSpecServiceService,
    private cdr: ChangeDetectorRef,
    private localStorage: LocalStorageService,
    private eventMessage: EventMessageService,
    private paginationService: PaginationService,
    private translate: TranslateService
  ) {
    this.eventMessage.messages$
    .pipe(takeUntil(this.destroy$))
    .subscribe(ev => {
      if(ev.type === 'ChangedSession') {
        this.initServices();
      }
      if(ev.type === 'ProviderStatsLoaded') {
        this.applyProviderStats(ev.value as ProviderStats);
      }
    })
  }

  ngOnInit() {
    this.initServices();
  }

  ngOnDestroy(){
    this.paginationRequestId++;
    this.servSpecService.resetFilteredPaginationToken();
    this.destroy$.next();
    this.destroy$.complete();
  }

  initServices(){
    this.loading=true;
    this.servSpecs=[];
    let aux = this.localStorage.getObject('login_items') as LoginInfo;
    if(aux.logged_as==aux.id){
      this.partyId = aux.partyId;
    } else {
      let loggedOrg = aux.organizations.find((element: { id: any; }) => element.id == aux.logged_as)
      this.partyId = loggedOrg.partyId
    }

    this.getServSpecs(false);
    this.loadStatusCounts();
    let input = document.querySelector('[type=search]')
    if(input!=undefined){
      input.addEventListener('input', e => {
        console.log(`Input updated`)
        if(this.searchField.value==''){
          this.filter=undefined;
          this.getServSpecs(false);
        }
      });
    }
    initFlowbite();
  }

  ngAfterViewInit(){
    initFlowbite();
  }

  goToCreate(){
    this.eventMessage.emitSellerCreateServiceSpec(true);
  }

  goToUpdate(serv:any){
    this.eventMessage.emitSellerUpdateServiceSpec(serv);
  }

  async getServSpecs(next: boolean) {
    if (next && (this.loading || this.loading_more || !this.page_check)) return;

    if (!next) {
      this.paginationRequestId++;
      this.servSpecService.resetFilteredPaginationToken();
      this.page = 0;
      this.servSpecs = [];
      this.nextServSpecs = [];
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
      stopOnShortPage: this.selectedTab === 'Deleted'
    };

    return this.paginationService.getItemsPaginated(this.page, this.SERV_SPEC_LIMIT, next, this.servSpecs, this.nextServSpecs, options,
      (offset: number) => requestId === this.paginationRequestId
        ? this.servSpecService.getServiceSpecByUser(offset, options.filters, options.partyId, options.sort, options.stopOnShortPage)
        : Promise.resolve([])).then(data => {
      if (requestId !== this.paginationRequestId) return;
      this.page_check = data.page_check;
      this.servSpecs = data.items;
      this.nextServSpecs = data.nextItems;
      this.page = data.page;
      this.loading = false;
      this.loading_more = false;
    });
  }

  async next(){
    await this.getServSpecs(true);
  }

  filterInventoryByKeywords(){

  }

  onStateFilterChange(filter:string){
    const index = this.status.findIndex(item => item === filter);
    if (index !== -1) {
      this.status.splice(index, 1);
    } else {
      this.status.push(filter)
    }
    this.getServSpecs(false);
  }

  selectTab(tab: string) {
    if (tab === this.selectedTab) return;
    this.selectedTab = tab;
    this.status = [...this.tabStatusMap[tab]];
    this.page = 0;
    this.getServSpecs(false);
  }

  loadStatusCounts() {
    this.applyProviderStats((this.eventMessage as any).getLatestProviderStats?.() ?? null);
  }

  private applyProviderStats(stats: ProviderStats | null): void {
    this.statusCounts = tabCountsFromProviderStats(stats, 'serviceSpecification', this.tabStatusMap);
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

  rowStatusBadge(serv: any): { text: string, bg: string, color: string } {
    const hasChars = (serv?.specCharacteristic && serv.specCharacteristic.length > 0);
    if(serv?.lifecycleStatus === 'Launched'){
      return { text: 'Validated', bg: 'rgb(var(--theme-status-success-bg))', color: 'rgb(var(--theme-status-success-text))' };
    }
    if(serv?.lifecycleStatus === 'Retired' || serv?.lifecycleStatus === 'Obsolete'){
      return { text: 'Deleted', bg: 'rgb(var(--theme-status-danger-bg))', color: 'rgb(var(--theme-status-danger-text))' };
    }
    if(hasChars){
      return { text: 'Ready to be validated', bg: 'rgb(var(--theme-status-ready-bg))', color: 'rgb(var(--theme-status-ready-text))' };
    }
    return { text: 'Not completed', bg: 'rgb(var(--theme-status-warning-bg))', color: 'rgb(var(--theme-status-warning-text))' };
  }

  validateServ(serv: any){
    if(!serv?.id) return;
    this.servSpecService.updateServSpec({ lifecycleStatus: 'Launched' }, serv.id).subscribe({
      next: () => {
        this.openMenuIdx = null;
          this.eventMessage.emitSpecCreated(this.translate.instant('CREATE_SERV_SPEC._validate_success'));
          this.eventMessage.emitProviderStatsTransition({
            entity: 'serviceSpecification',
            previousLifecycleStatus: serv.lifecycleStatus as LifecycleStatus,
            nextLifecycleStatus: 'Launched'
          });
          this.getServSpecs(false);
          this.loadStatusCounts();
        },
      error: (error: any) => {
        this.openMenuIdx = null;
        this.eventMessage.emitSpecCreated(
          formatApiErrorMessage(this.translate, 'CREATE_SERV_SPEC._validate_error', error),
          'error'
        );
      }
    });
  }

  deleteServ(serv: any){
    if(!serv?.id) return;
    this.openMenuIdx = null;
    this.deleteConfirmation = serv;
  }

  cancelDeleteServ(): void {
    if (this.deleteLoading) return;
    this.deleteConfirmation = null;
  }

  confirmDeleteServ(): void {
    if (!this.deleteConfirmation || this.deleteLoading) return;
    const serv = this.deleteConfirmation;
    this.deleteLoading = true;
    this.performDeleteServ(serv);
  }

  get deleteServName(): string {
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

  private performDeleteServ(serv: any) {
    const permanent = serv.lifecycleStatus === 'Active';
    const lifecycleStatus: LifecycleStatus | null = permanent ? null : 'Retired';
    const onSuccess = () => {
      this.clearDeleteConfirmation();
      this.eventMessage.emitSpecCreated(this.translate.instant(permanent
        ? 'OFFERINGS._service_spec_delete_permanent_success'
        : 'OFFERINGS._service_spec_delete_success'));
      this.eventMessage.emitProviderStatsTransition({
        entity: 'serviceSpecification',
        previousLifecycleStatus: serv.lifecycleStatus as LifecycleStatus,
        nextLifecycleStatus: lifecycleStatus
      });
      this.getServSpecs(false);
      this.loadStatusCounts();
    };
    const onError = (err: any) => {
      this.clearDeleteConfirmation();
      console.error('Serv spec delete failed', err);
      this.eventMessage.emitSpecCreated(
        formatApiErrorMessage(this.translate, permanent
          ? 'OFFERINGS._service_spec_delete_permanent_error'
          : 'OFFERINGS._service_spec_delete_error', err),
        'error'
      );
    };
    const request$ = permanent
      ? this.servSpecService.deleteServSpec(serv.id)
      : this.servSpecService.updateServSpec({ lifecycleStatus }, serv.id);
    request$.subscribe({
      next: onSuccess,
      error: onError
    });
  }

  onSortChange(event: any) {
    if(event.target.value=='name'){
      this.sort='name'
    }else{
      this.sort=undefined
    }
    this.getServSpecs(false);
  }

  hasLongWord(str: string | undefined, threshold = 20) {
    if(str){
      return str.split(/\s+/).some(word => word.length > threshold);
    } else {
      return false
    }
  }
}
