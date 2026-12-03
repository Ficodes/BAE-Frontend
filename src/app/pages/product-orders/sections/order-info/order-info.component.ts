import { Component, OnInit, ChangeDetectorRef, ElementRef, ViewChild, AfterViewInit, HostListener, OnDestroy } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { LoginInfo, billingAccountCart } from 'src/app/models/interfaces';
import { ApiServiceService } from 'src/app/services/product-service.service';
import { AccountServiceService } from 'src/app/services/account-service.service';
import {LocalStorageService} from "src/app/services/local-storage.service";
import { ProductOrderService } from 'src/app/services/product-order-service.service';
import { PaginationService } from 'src/app/services/pagination.service';
import { FastAverageColor } from 'fast-average-color';
import {components} from "src/app/models/product-catalog";
import type { components as OrderModels } from 'src/app/models/product-order';
import { FormGroup, FormControl, Validators } from '@angular/forms';
import { Router } from '@angular/router';
type ProductOffering = components["schemas"]["ProductOffering"];
type ProductOrder = OrderModels["schemas"]["ProductOrder"];
import { phoneNumbers, countries } from 'src/app/models/country.const'
import {Drawer, initFlowbite, Modal} from 'flowbite';
import {EventMessageService} from "src/app/services/event-message.service";
import moment from 'moment';
import { environment } from 'src/environments/environment';
import {faIdCard, faSort, faSwatchbook} from "@fortawesome/pro-solid-svg-icons";
import { TranslateModule } from '@ngx-translate/core';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import {SharedModule} from "../../../../shared/shared.module";
import { v4 as uuidv4 } from 'uuid';
import { from, Observable, Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';

@Component({
  selector: 'app-order-info',
  standalone: true,
  imports: [TranslateModule, FontAwesomeModule, CommonModule, SharedModule],
  providers: [DatePipe],
  templateUrl: './order-info.component.html',
  styleUrl: './order-info.component.css'
})
export class OrderInfoComponent implements OnInit, AfterViewInit, OnDestroy {
  loading: boolean = false;
  orders:any[]=[];
  nextOrders:any[]=[];
  profile:any;
  partyId:any='';
  showOrderDetails:boolean=false;
  orderToShow:any;
  dateRange = new FormControl();
  countries: any[] = countries;
  preferred:boolean=false;
  loading_more: boolean = false;
  page_check:boolean = true;
  showError: boolean = false;
  errorMessage: string = '';
  customerName$!: Observable<string>;

  page: number=0;
  ORDER_LIMIT: number = environment.ORDER_LIMIT;
  filters: any[]=[];
  actionFilters: string[] = [];
  check_custom:boolean=false;

  buyerRole: string = environment.BUYER_ROLE;
  sellerRole: string = environment.SELLER_ROLE;

  isSeller:boolean = false;
  role:any = this.buyerRole

  // Confirm modal stuff
  @ViewChild('confirmModal') confirmModal!: ElementRef;
  actionType: string = '';
  selectedItem: any = null;
  private modalInstance?: Modal;
  private pendingOrderSave?: Promise<void>;
  private pendingOrderList?: Promise<unknown>;

  get savingOrder(): boolean {
    return !!this.pendingOrderSave;
  }

  get orderActionsDisabled(): boolean {
    return this.savingOrder || !!this.pendingOrderList;
  }

  // Note's drawer
  isDrawerOpen = false;
  drawerInstance: Drawer | null = null;
  selectedOrder: any = null;
  newNoteText = '';
  currentUser!: string;
  isLoading = false;
  isUpdating = false;

  @ViewChild('noteContainer') noteContainer!: ElementRef;

  userCache = new Map<string, string>(); // Caching userId -> username


  protected readonly faIdCard = faIdCard;
  protected readonly faSort = faSort;
  protected readonly faSwatchbook = faSwatchbook;
  private destroy$ = new Subject<void>();

  constructor(
    private localStorage: LocalStorageService,
    private api: ApiServiceService,
    private cdr: ChangeDetectorRef,
    private router: Router,
    private accountService: AccountServiceService,
    private orderService: ProductOrderService,
    private eventMessage: EventMessageService,
    private paginationService: PaginationService,
  ) {
    this.eventMessage.messages$
    .pipe(takeUntil(this.destroy$))
    .subscribe(ev => {
      if(ev.type === 'ChangedSession') {
        this.initPartyInfo();
      }
    })
  }

  @HostListener('document:click')
  onClick() {
    if(this.showOrderDetails==true){
      this.showOrderDetails=false;
      this.cdr.detectChanges();
    }
    //initFlowbite();
  }

  openModal(action: string, item: any) {
    if (this.orderActionsDisabled) return;
    this.actionType = action;
    this.selectedItem = item;
    if (this.modalInstance) {
      this.modalInstance.show();
    } else {
      console.error("Modal instance is not initialized!");
    }  }

  closeModal() {
    if (!this.savingOrder) this.modalInstance?.hide();
  }

  handleError(msg: string) {
    this.errorMessage = msg;
    this.showError = true;
    setTimeout(() => (this.showError = false), 3000);
  }

  async confirmAction(): Promise<void> {
    if (this.orderActionsDisabled || !this.orderToShow || !this.selectedItem) return;

    const order = this.orders.find(row => row.id === this.orderToShow.id) ?? this.orderToShow;
    this.pendingOrderSave = this.updateLifecycle(order, this.selectedItem.productOrderItem.id, this.actionType);
    try {
      await this.pendingOrderSave;
    } finally {
      this.pendingOrderSave = undefined;
      this.closeModal();
    }
  }

  private async updateLifecycle(order: any, itemId: string, state: string): Promise<void> {
    const author = this.partyId;
    const productOrderItem = order.productOrderItem.map((line: ProductOrder['productOrderItem'][number]) =>
      line.id === itemId ? { ...line, state } : line
    );
    let confirmed: ProductOrder;
    try {
      confirmed = await this.patchOrder(order, { productOrderItem });
    } catch {
      this.handleError('Error updating order state');
      return;
    }

    const confirmedItem = confirmed.productOrderItem.find(line => line.id === itemId);
    if (!confirmedItem?.state) return;

    const newNote = {
      text: `Order state updated to ${confirmedItem.state}`,
      id: `urn:ngsi-ld:note:${uuidv4()}`,
      author,
      date: new Date().toISOString()
    };
    try {
      await this.patchOrder(order, { note: [...(confirmed.note ?? []), newNote] });
    } catch {
      this.handleError('Order state updated, but its note could not be saved.');
    }
  }

  private async patchOrder(order: any, changes: object): Promise<ProductOrder> {
    const response = await this.orderService.updateOrder(order.id, changes) as ProductOrder;
    const itemsById = new Map(response.productOrderItem.map(line => [line.id, line]));
    // Billing details and offering data are loaded separately for the order table.
    const billingAccount = { ...order.billingAccount, ...response.billingAccount };
    const productOrderItems = order.productOrderItems.flatMap((details: any) => {
      const line = itemsById.get(details.productOrderItem.id);
      return line ? [{ ...details, productOrderItem: line }] : [];
    });
    Object.assign(order, response, { state: response.state, note: response.note, billingAccount, productOrderItems });
    if (this.orderToShow?.id === order.id) this.orderToShow = order;
    return response;
  }

  ngOnInit() {
    this.loading = true;
    this.initPartyInfo();
  }

  ngOnDestroy(){
    this.destroy$.next();
    this.destroy$.complete();
  }

  initPartyInfo(){
    let aux = this.localStorage.getObject('login_items') as LoginInfo;
    if(JSON.stringify(aux) != '{}' && (((aux.expire - moment().unix())-4) > 0)) {
      if(aux.logged_as==aux.id){
        this.partyId = aux.partyId;
        this.currentUser = aux.user;
        let userRoles = aux.roles.map((elem: any) => {
          return elem.name
        })
        if (userRoles.includes(this.sellerRole)) {
          this.isSeller = true;
        }
      } else {
        let loggedOrg = aux.organizations.find((element: { id: any; }) => element.id == aux.logged_as);
        this.partyId = loggedOrg.partyId;
        let orgRoles = loggedOrg.roles.map((elem: any) => {
          return elem.name
        })
        if (orgRoles.includes(this.sellerRole)) {
          this.isSeller = true;
        }
      }
      //this.partyId = aux.partyId;
      this.page = 0;
      this.orders = [];
      this.getOrders(false);
    }
    initFlowbite();
  }

  ngAfterViewInit(): void{
    initFlowbite();
    const drawerElement = document.getElementById('drawer-notes');
    if (drawerElement) {
      this.drawerInstance = new Drawer(drawerElement, { placement: 'right', backdrop: false });
    }
    setTimeout(() => {
      if (this.confirmModal) {
        this.modalInstance = new Modal(this.confirmModal.nativeElement, { closable: false });
      }
    }, 100);
  }

  // Note's drawer functionality
  toggleDrawer(order: any): void {
    this.selectedOrder = order;
    if (this.drawerInstance) {
      this.isLoading = true;
      this.drawerInstance.show();
      // 1s before showing notes
      setTimeout(() => {
        this.isLoading = false;

        // Sorts notes (older before)
        if (this.selectedOrder?.note?.length) {
          this.selectedOrder.note.sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime());
        }

        this.scrollToBottom();
      }, 1000);
    }
    this.isDrawerOpen = true;
  }

  closeDrawer(): void {
    if (this.drawerInstance) {
      this.drawerInstance.hide();
      //Clear note's textarea
      this.newNoteText = '';
    }
    this.isDrawerOpen = false;
  }

  @HostListener('document:keydown.escape', ['$event'])
  handleEscapeKey(event: KeyboardEvent): void {
    if (this.modalInstance?.isVisible()) {
      this.closeModal();
      return;
    }
    this.closeDrawer();
  }

  private scrollToBottom(): void {
    if (this.noteContainer) {
      setTimeout(() => {
        this.noteContainer.nativeElement.scrollTop = this.noteContainer.nativeElement.scrollHeight;
      }, 100);
    }
  }

  getProductImage(prod:ProductOffering) {
    let profile = prod?.attachment?.filter(item => item.name === 'Profile Picture') ?? [];
    let images = prod.attachment?.filter(item => item.attachmentType === 'Picture') ?? [];
    if(profile.length!=0){
      images = profile;
    }
    return images.length > 0 ? images?.at(0)?.url : 'https://placehold.co/600x400/svg';
  }

  async getOrders(next: boolean): Promise<void> {
    if (this.pendingOrderSave) await this.pendingOrderSave;
    this.loading = !next;
    this.loading_more = next;
    const options = {
      filters: this.filters,
      partyId: this.partyId,
      orders: this.orders,
      role: this.role,
      actionFilters: this.actionFilters
    };

    const request = this.paginationService.getItemsPaginated(
      this.page, this.ORDER_LIMIT, next, [...this.orders], this.nextOrders, options,
      this.paginationService.getOrders.bind(this.paginationService)
    );
    this.pendingOrderList = request;
    try {
      const data = await request;
      if (this.pendingOrderList !== request) return;
      this.orders = data.items;
      this.nextOrders = data.nextItems;
      this.page = data.page;
      this.page_check = data.page_check;
    } finally {
      if (this.pendingOrderList === request) {
        this.pendingOrderList = undefined;
        this.loading = false;
        this.loading_more = false;
      }
    }
  }

  async next(){
    console.log("-order-info-NEXT--")
    await this.getOrders(true);
  }

  onStateFilterChange(filter:string){
    const index = this.filters.findIndex(item => item === filter);
    if (index !== -1) {
      this.filters.splice(index, 1);
    } else {
      this.filters.push(filter)
    }
    this.getOrders(false);
  }

  onActionFilterChange(action:string){
    const index = this.actionFilters.findIndex(item => item === action);
    if (index !== -1) {
      this.actionFilters.splice(index, 1);
    } else {
      this.actionFilters.push(action)
    }
    this.getOrders(false);
  }

  isFilterSelected(filter:any){
    const index = this.filters.findIndex(item => item === filter);
    if (index !== -1) {
      return true
    } else {
      return false;
    }
  }

  getTotalPrice(items:any[]){
    let totalPrice = [];
    let insertCheck = false;
    this.check_custom=false;
    for(let i=0; i<items.length; i++){
      insertCheck = false;
      if(totalPrice.length == 0 && items[i].productOfferingPrice != undefined){
        if(items[i].productOfferingPrice.priceType != 'custom'){
          totalPrice.push(items[i].productOfferingPrice);
        } else {
          this.check_custom=true;
        }
      } else {
        for(let j=0; j<totalPrice.length; j++){
          if(items[i].productOfferingPrice != undefined){
            if(items[i].productOfferingPrice.priceType != 'custom'){
              if(items[i].productOfferingPrice.priceType == totalPrice[j].priceType && items[i].productOfferingPrice.unit == totalPrice[j].unit && items[i].productOfferingPrice.text == totalPrice[j].text){
                totalPrice[j].price=totalPrice[j].price+items[i].productOfferingPrice.price;
                insertCheck=true;
              }
            } else {
              this.check_custom=true;
            }
          }
        }
        if(insertCheck==false){
          if(items[i].productOfferingPrice != undefined){
            if(items[i].productOfferingPrice.priceType != 'custom'){
              totalPrice.push(items[i].productOfferingPrice);
              insertCheck=true;
            } else {
              this.check_custom=true;
            }
          }
        }
      }
    }
    return totalPrice
  }

  toggleShowDetails(order:any){
    if (this.orderActionsDisabled) return;
    this.showOrderDetails=true;
    this.orderToShow=order;
    this.customerName$ = from(this.getCustomerName());
  }

  async onRoleChange(role: any) {
    this.role = role;
    await this.getOrders(false);
  }

  hasProcurementAutomaticTerm(item: any): boolean {
    return item.productOfferingTerm?.some(
      (term: any) => term.name === "procurement" && term.description === "automatic"
    );
  }


  hasNotes(order: any): boolean{
    return !!order.note;
  }

  async addNote(): Promise<void> {
    if (!this.newNoteText.trim()) return;

    const newNote = {
      text: this.newNoteText,
      id: `urn:ngsi-ld:note:${uuidv4()}`,
      author: this.partyId,
      date: new Date().toISOString()
    };

    // Add the note to the UI immediately
    this.selectedOrder.note.push(newNote);
    this.newNoteText = ''; // Clear input field
    this.isUpdating = true;
    this.scrollToBottom();

    try {
      // Send update request to the backend
      const patchData = { note: this.selectedOrder.note };

      await this.orderService.updateOrder(this.selectedOrder.id, patchData);
      console.log('Order notes updated successfully');
    } catch (error) {
      this.handleError("Error updating order notes");
      console.error('Error updating order notes:', error);
      // Remove the note if update fails
      this.selectedOrder.note.pop();
    } finally {
      this.isUpdating = false;
    }
  }

  private async getCustomerName(): Promise<string> {
    if (this.orderToShow?.relatedParty) {
      const customer = this.orderToShow.relatedParty.find(
        (party: any) => party.role?.toLowerCase() === this.buyerRole.toLowerCase()
      );
      if (customer?.id) {
        return this.getUsername(customer.id);
      }
    }
    return '';
  }

  async getUsername(partyId: string): Promise<string> {
    if (this.userCache.has(partyId)) {
      return this.userCache.get(partyId)!;
    }

    try {
      let username: string;

      if (partyId.startsWith('urn:ngsi-ld:individual:')) {
        // Get individual user info
        const userInfo = await this.accountService.getUserInfo(partyId);
        username = `${userInfo?.givenName || ''} ${userInfo?.familyName || ''}`.trim() || `Unknown (${partyId})`;
      } else if (partyId.startsWith('urn:ngsi-ld:organization:')) {
        // Get organization info
        const orgInfo = await this.accountService.getOrgInfo(partyId);
        username = orgInfo?.tradingName || `Unknown Organization (${partyId})`;
      } else {
        username = `Unknown (${partyId})`;
      }

      // Store in cache
      this.userCache.set(partyId, username);
      return username;
    } catch (error) {
      console.error('Error fetching name for', partyId, error);
      return `Unknown (${partyId})`;
    }
  }

  formatDate(dateString: string): string {
    const date = new Date(dateString);
    return `${date.toLocaleDateString()} ${date.toLocaleTimeString()}`;
  }

  protected readonly JSON = JSON;
}
