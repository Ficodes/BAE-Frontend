import { Component, OnInit, ChangeDetectorRef, OnDestroy, HostListener } from '@angular/core';
import { Router } from '@angular/router';
import { FormControl } from '@angular/forms';
import {faIdCard, faSort, faSwatchbook} from "@fortawesome/pro-solid-svg-icons";
import {components} from "src/app/models/product-catalog";
import { environment } from 'src/environments/environment';
import { ApiServiceService } from 'src/app/services/product-service.service';
import { ResourceSpecServiceService } from 'src/app/services/resource-spec-service.service';
import { PaginationService } from 'src/app/services/pagination.service';
import {LocalStorageService} from "src/app/services/local-storage.service";
import { LoginInfo } from 'src/app/models/interfaces';
import {EventMessageService} from "src/app/services/event-message.service";
import { initFlowbite } from 'flowbite';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { TranslateService } from '@ngx-translate/core';
import { formatApiErrorMessage } from 'src/app/shared/error-message/api-error-message';
import { LifecycleStatus, ProviderStats, tabCountsFromProviderStats } from 'src/app/models/provider-stats.model';

@Component({
  selector: 'seller-resource-spec',
  templateUrl: './seller-resource-spec.component.html',
  styleUrl: './seller-resource-spec.component.css'
})
export class SellerResourceSpecComponent implements OnInit, OnDestroy {
  protected readonly faIdCard = faIdCard;
  protected readonly faSort = faSort;
  protected readonly faSwatchbook = faSwatchbook;

  searchField = new FormControl();

  resSpecs:any[]=[];
  nextResSpecs:any[]=[];
  page:number=0;
  RES_SPEC_LIMIT: number = environment.RES_SPEC_LIMIT;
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
    private resSpecService: ResourceSpecServiceService,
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
        this.initResources();
      }
      if(ev.type === 'ProviderStatsLoaded') {
        this.applyProviderStats(ev.value as ProviderStats);
      }
    })
  }

  ngOnInit() {
    this.initResources();
  }

  ngOnDestroy(){
    this.paginationRequestId++;
    this.resSpecService.resetFilteredPaginationToken();
    this.destroy$.next();
    this.destroy$.complete();
  }

  initResources(){
    this.loading=true;
    this.resSpecs=[];
    let aux = this.localStorage.getObject('login_items') as LoginInfo;
    if(aux.logged_as==aux.id){
      this.partyId = aux.partyId;
    } else {
      let loggedOrg = aux.organizations.find((element: { id: any; }) => element.id == aux.logged_as)
      this.partyId = loggedOrg.partyId
    }

    this.getResSpecs(false);
    this.loadStatusCounts();
    let input = document.querySelector('[type=search]')
    if(input!=undefined){
      input.addEventListener('input', e => {
        // Easy way to get the value of the element who trigger the current `e` event
        console.log(`Input updated`)
        if(this.searchField.value==''){
          this.filter=undefined;
          this.getResSpecs(false);
        }
      });
    }
    initFlowbite();
  }

  ngAfterViewInit(){
    initFlowbite();
  }


  goToCreate(){
    this.eventMessage.emitSellerCreateResourceSpec(true);
  }

  goToUpdate(res:any){
    this.eventMessage.emitSellerUpdateResourceSpec(res);
  }

  async getResSpecs(next: boolean) {
    if (next && (this.loading || this.loading_more || !this.page_check)) return;

    if (!next) {
      this.paginationRequestId++;
      this.resSpecService.resetFilteredPaginationToken();
      this.page = 0;
      this.resSpecs = [];
      this.nextResSpecs = [];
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

    return this.paginationService.getItemsPaginated(this.page, this.RES_SPEC_LIMIT, next, this.resSpecs, this.nextResSpecs, options,
      (offset: number) => requestId === this.paginationRequestId
        ? this.resSpecService.getResourceSpecByUser(offset, options.filters, options.partyId, options.sort, options.stopOnShortPage)
        : Promise.resolve([])).then(data => {
      if (requestId !== this.paginationRequestId) return;
      this.page_check = data.page_check;
      this.resSpecs = data.items;
      this.nextResSpecs = data.nextItems;
      this.page = data.page;
      this.loading = false;
      this.loading_more = false;
    });
  }

  async next(){
    await this.getResSpecs(true);
  }

  filterInventoryByKeywords(){

  }

  onStateFilterChange(filter:string){
    const index = this.status.findIndex(item => item === filter);
    if (index !== -1) {
      this.status.splice(index, 1);
      console.log('elimina filtro')
      console.log(this.status)
    } else {
      console.log('añade filtro')
      console.log(this.status)
      this.status.push(filter)
    }
    this.getResSpecs(false);
  }

  selectTab(tab: string) {
    if (tab === this.selectedTab) return;
    this.selectedTab = tab;
    this.status = [...this.tabStatusMap[tab]];
    this.page = 0;
    this.getResSpecs(false);
  }

  loadStatusCounts() {
    this.applyProviderStats((this.eventMessage as any).getLatestProviderStats?.() ?? null);
  }

  private applyProviderStats(stats: ProviderStats | null): void {
    this.statusCounts = tabCountsFromProviderStats(stats, 'resourceSpecification', this.tabStatusMap);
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

  rowStatusBadge(res: any): { text: string, bg: string, color: string } {
    const hasChars = (res?.resourceSpecCharacteristic && res.resourceSpecCharacteristic.length > 0);
    if(res?.lifecycleStatus === 'Launched'){
      return { text: 'Validated', bg: 'rgb(var(--theme-status-success-bg))', color: 'rgb(var(--theme-status-success-text))' };
    }
    if(res?.lifecycleStatus === 'Retired' || res?.lifecycleStatus === 'Obsolete'){
      return { text: 'Deleted', bg: 'rgb(var(--theme-status-danger-bg))', color: 'rgb(var(--theme-status-danger-text))' };
    }
    if(hasChars){
      return { text: 'Ready to be validated', bg: 'rgb(var(--theme-status-ready-bg))', color: 'rgb(var(--theme-status-ready-text))' };
    }
    return { text: 'Not completed', bg: 'rgb(var(--theme-status-warning-bg))', color: 'rgb(var(--theme-status-warning-text))' };
  }

  validateRes(res: any){
    if(!res?.id) return;
    this.resSpecService.updateResSpec({ lifecycleStatus: 'Launched' }, res.id).subscribe({
      next: () => {
        this.openMenuIdx = null;
          this.eventMessage.emitSpecCreated(this.translate.instant('CREATE_RES_SPEC._validate_success'));
          this.eventMessage.emitProviderStatsTransition({
            entity: 'resourceSpecification',
            previousLifecycleStatus: res.lifecycleStatus as LifecycleStatus,
            nextLifecycleStatus: 'Launched'
          });
          this.getResSpecs(false);
          this.loadStatusCounts();
        },
      error: (error: any) => {
        this.openMenuIdx = null;
        this.eventMessage.emitSpecCreated(
          formatApiErrorMessage(this.translate, 'CREATE_RES_SPEC._validate_error', error),
          'error'
        );
      }
    });
  }

  deleteRes(res: any){
    if(!res?.id) return;
    this.openMenuIdx = null;
    this.deleteConfirmation = res;
  }

  cancelDeleteRes(): void {
    if (this.deleteLoading) return;
    this.deleteConfirmation = null;
  }

  confirmDeleteRes(): void {
    if (!this.deleteConfirmation || this.deleteLoading) return;
    const res = this.deleteConfirmation;
    this.deleteLoading = true;
    this.performDeleteRes(res);
  }

  get deleteResName(): string {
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

  private performDeleteRes(res: any) {
    const permanent = res.lifecycleStatus === 'Active';
    const lifecycleStatus: LifecycleStatus | null = permanent ? null : 'Retired';
    const onSuccess = () => {
      this.clearDeleteConfirmation();
      this.eventMessage.emitSpecCreated(this.translate.instant(permanent
        ? 'OFFERINGS._resource_spec_delete_permanent_success'
        : 'OFFERINGS._resource_spec_delete_success'));
      this.eventMessage.emitProviderStatsTransition({
        entity: 'resourceSpecification',
        previousLifecycleStatus: res.lifecycleStatus as LifecycleStatus,
        nextLifecycleStatus: lifecycleStatus
      });
      this.getResSpecs(false);
      this.loadStatusCounts();
    };
    const onError = (err: any) => {
      this.clearDeleteConfirmation();
      console.error('Res spec delete failed', err);
      this.eventMessage.emitSpecCreated(
        formatApiErrorMessage(this.translate, permanent
          ? 'OFFERINGS._resource_spec_delete_permanent_error'
          : 'OFFERINGS._resource_spec_delete_error', err),
        'error'
      );
    };
    const request$ = permanent
      ? this.resSpecService.deleteResSpec(res.id)
      : this.resSpecService.updateResSpec({ lifecycleStatus }, res.id);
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
    this.getResSpecs(false);
  }

  hasLongWord(str: string | undefined, threshold = 20) {
    if(str){
      return str.split(/\s+/).some(word => word.length > threshold);
    } else {
      return false
    }
  }
}
