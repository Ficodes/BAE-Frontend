import { Component, OnInit, ChangeDetectorRef, ElementRef, ViewChild, AfterViewInit, HostListener, OnDestroy } from '@angular/core';
import { LoginInfo, billingAccountCart } from 'src/app/models/interfaces';
import { ApiServiceService } from 'src/app/services/product-service.service';
import { AccountServiceService } from 'src/app/services/account-service.service';
import {LocalStorageService} from "../../services/local-storage.service";
import { ProductOrderService } from 'src/app/services/product-order-service.service';
import { FastAverageColor } from 'fast-average-color';
import {components} from "../../models/product-catalog";
import { FormGroup, FormControl, Validators } from '@angular/forms';
import { Router } from '@angular/router';
type ProductOffering = components["schemas"]["ProductOffering"];
import { initFlowbite } from 'flowbite';
import {EventMessageService} from "../../services/event-message.service";
import moment from 'moment';
import { environment } from 'src/environments/environment';
import { lastValueFrom } from 'rxjs';
import { HttpClient } from '@angular/common/http';
import { Type } from '@angular/core';
import { ThemeService } from 'src/app/services/theme.service';
import { OrgInfoComponent } from './profile-sections/org-info/org-info.component';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';

@Component({
  selector: 'app-user-profile',
  templateUrl: './user-profile.component.html',
  styleUrl: './user-profile.component.css'
})
export class UserProfileComponent implements OnInit, OnDestroy {
  show_profile: boolean = true;
  show_org_profile:boolean=false;
  show_orders: boolean = false;
  show_billing: boolean = false;
  show_revenue: boolean = false;
  show_sovereignty: boolean = false;
  loggedAsUser: boolean = true;
  /**
   * Whether the organization the user acts for is a provider. This is a property of the organization
   * (not of the user's roles) that onboarding does not store in the party yet, so it is hardcoded for now.
   */
  private readonly organizationIsProvider: boolean = true;
  isProvider: boolean = false;
  /** Organization form of the current theme; the default one unless the theme provides its own. */
  orgInfoComponent: Type<unknown> = OrgInfoComponent;

  /** Whether the sovereignty assessment feature is enabled in the administration. */
  get sovereigntyEnabled(): boolean {
    return environment.SOVEREIGNTY_ASSESSMENT_ENABLED === true;
  }
  profile:any;
  partyId:any='';
  token:string='';
  email:string='';
  private destroy$ = new Subject<void>();

  constructor(
    private localStorage: LocalStorageService,
    private cdr: ChangeDetectorRef,
    private eventMessage: EventMessageService,
    private http: HttpClient,
    private themeService: ThemeService
  ) {
    this.themeService.currentTheme$.pipe(takeUntil(this.destroy$)).subscribe(theme => {
      this.orgInfoComponent = theme?.profile?.organizationInfo ?? OrgInfoComponent;
    });
    this.eventMessage.messages$
    .pipe(takeUntil(this.destroy$))
    .subscribe(ev => {
      if(ev.type === 'ChangedSession') {
        this.initPartyInfo();
      }
    })
  }

  ngOnInit() {
    let today = new Date();
    today.setMonth(today.getMonth()-1);
    this.initPartyInfo();
    setTimeout(() => {
      initFlowbite();
    }, 100);
  }

  ngOnDestroy(){
    this.destroy$.next();
    this.destroy$.complete();
  }

  initPartyInfo(){
    let aux = this.localStorage.getObject('login_items') as LoginInfo;
    if(JSON.stringify(aux) != '{}' && (((aux.expire - moment().unix())-4) > 0)) {
      this.token=aux.token;
      this.email=aux.email;
      if(aux.logged_as==aux.id){
        this.partyId = aux.partyId;
        this.loggedAsUser=true;
        this.isProvider=false;
        this.show_profile=true;
        this.show_org_profile=false;
        this.getProfile();
      } else {
        let loggedOrg = aux.organizations.find((element: { id: any; }) => element.id == aux.logged_as);
        this.partyId = loggedOrg.partyId;
        this.loggedAsUser=false;
        this.isProvider = this.organizationIsProvider;
        this.show_profile=false;
        this.show_org_profile=true;
        this.getOrgProfile();
      }
      //this.partyId = aux.partyId;

    }
    initFlowbite();
  }

  getProfile(){
    this.show_billing=false;
    this.show_profile=true;
    this.show_orders=false;
    this.show_org_profile=false;
    this.show_revenue=false;
    this.show_sovereignty=false;
    this.selectGeneral();
  }

  getOrgProfile(){
    this.show_billing=false;
    this.show_profile=false;
    this.show_orders=false;
    this.show_org_profile=true;
    this.show_revenue=false;
    this.show_sovereignty=false;
    this.selectGeneral();
    setTimeout(() => {
      initFlowbite();
    }, 100);
  }

  getBilling(){
    this.selectBilling();
    this.show_billing=true;
    this.show_profile=false;
    this.show_orders=false;
    this.show_org_profile=false;
    this.show_revenue=false;
    this.show_sovereignty=false;
    this.cdr.detectChanges();
    initFlowbite();
  }

  getRevenue(){
    this.selectRevenue();
    this.show_billing=false;
    this.show_profile=false;
    this.show_orders=false;
    this.show_org_profile=false;
    this.show_revenue=true;
    this.show_sovereignty=false;
    this.cdr.detectChanges();
    initFlowbite();
  }

  getSovereignty(){
    this.show_billing=false;
    this.show_profile=false;
    this.show_orders=false;
    this.show_org_profile=false;
    this.show_revenue=false;
    this.show_sovereignty=true;
    this.cdr.detectChanges();
  }

  getPayment() {
    const paymentInfoUrl = `${environment.BASE_URL}/paymentInfo`;

    lastValueFrom(this.http.get<any>(paymentInfoUrl)).then(data => {
      window.open(data.providerUrl, '_blank');
    }).catch(() => {
    });
  }

  getLear() {
    const url = `${environment.LEAR_URL}`
    window.open(url, '_blank');
  }

  goToOrders(){
    this.selectOrder();
    this.show_billing=false;
    this.show_profile=false;
    this.show_orders=true;
    this.show_org_profile=false;
    this.show_revenue=false;
    this.show_sovereignty=false;
    this.cdr.detectChanges();
  }

  selectGeneral(){
    let bill_button = document.getElementById('bill-button')
    let general_button = document.getElementById('general-button')
    let order_button = document.getElementById('order-button')
    let revenue_button = document.getElementById('revenue-button')

    this.selectMenu(general_button,'text-white bg-primary-100');
    this.unselectMenu(bill_button,'text-white bg-primary-100');
    this.unselectMenu(order_button,'text-white bg-primary-100');
    this.unselectMenu(revenue_button,'text-white bg-primary-100');
  }

  selectBilling(){
    let bill_button = document.getElementById('bill-button')
    let general_button = document.getElementById('general-button')
    let order_button = document.getElementById('order-button')
    let revenue_button = document.getElementById('revenue-button')

    this.selectMenu(bill_button,'text-white bg-primary-100');
    this.unselectMenu(general_button,'text-white bg-primary-100');
    this.unselectMenu(order_button,'text-white bg-primary-100');
    this.unselectMenu(revenue_button,'text-white bg-primary-100');
  }

  selectOrder(){
    let bill_button = document.getElementById('bill-button')
    let general_button = document.getElementById('general-button')
    let order_button = document.getElementById('order-button')
    let revenue_button = document.getElementById('revenue-button')

    this.selectMenu(order_button,'text-white bg-primary-100');
    this.unselectMenu(bill_button,'text-white bg-primary-100');
    this.unselectMenu(general_button,'text-white bg-primary-100');
    this.unselectMenu(revenue_button,'text-white bg-primary-100');
  }

  selectRevenue(){
    let bill_button = document.getElementById('bill-button')
    let general_button = document.getElementById('general-button')
    let order_button = document.getElementById('order-button')
    let revenue_button = document.getElementById('revenue-button')

    this.selectMenu(revenue_button,'text-white bg-primary-100');
    this.unselectMenu(bill_button,'text-white bg-primary-100');
    this.unselectMenu(general_button,'text-white bg-primary-100');
    this.unselectMenu(order_button,'text-white bg-primary-100');
  }

  removeClass(elem: HTMLElement, cls:string) {
    var str = " " + elem.className + " ";
    elem.className = str.replace(" " + cls + " ", " ").replace(/^\s+|\s+$/g, "");
  }

  addClass(elem: HTMLElement, cls:string) {
      elem.className += (" " + cls);
  }

  unselectMenu(elem:HTMLElement | null,cls:string){
    if(elem != null){
      if(elem.className.match(cls)){
        this.removeClass(elem,cls)
      }
    }
  }

  selectMenu(elem:HTMLElement| null,cls:string){
    if(elem != null){
      if(elem.className.match(cls)){
      } else {
        this.addClass(elem,cls)
      }
    }
  }
}
