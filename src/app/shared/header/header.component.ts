import { AfterViewInit, ChangeDetectorRef, Component, DoCheck, ElementRef, HostListener, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs/operators';
import {
  faAddressCard,
  faAnglesLeft,
  faArrowRight,
  faArrowRightFromBracket,
  faBars,
  faBoxesStacked,
  faBrain,
  faCartShopping,
  faClipboardCheck,
  faCogs,
  faDisplay,
  faHandHoldingBox,
  faMoon,
  faPieChart,
  faReceipt,
  faRuler,
  faSun,
  faUser,
  faUsers
} from '@fortawesome/sharp-solid-svg-icons';
import { TranslateService } from '@ngx-translate/core';
import { initFlowbite } from 'flowbite';
import moment from 'moment';
import { Subject, Subscription } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { environment } from 'src/environments/environment';
import * as uuid from 'uuid';

import { LoginInfo } from 'src/app/models/interfaces';
import { LoginServiceService } from 'src/app/services/login-service.service';
import { ApiServiceService } from 'src/app/services/product-service.service';
import { QrVerifierService } from 'src/app/services/qr-verifier.service';
import { EventMessageService } from '../../services/event-message.service';
import { LocalStorageService } from '../../services/local-storage.service';
import { ShoppingCartServiceService } from '../../services/shopping-cart-service.service';
import { ThemeMode, ThemeService } from '../../services/theme.service';
import { NavLink, ThemeAuthUrlsConfig, ThemeConfig } from '../../themes';

@Component({
  selector: 'bae-header',
  templateUrl: './header.component.html',
  styleUrls: ['./header.component.css']
})
export class HeaderComponent implements OnInit, AfterViewInit, DoCheck, OnDestroy {
  @ViewChild('navbarbutton') navbarbutton?: ElementRef<HTMLElement>;

  constructor(
    private translate: TranslateService,
    private localStorage: LocalStorageService,
    private api: ApiServiceService,
    private loginService: LoginServiceService,
    private cdr: ChangeDetectorRef,
    private route: ActivatedRoute,
    private eventMessage: EventMessageService,
    private router: Router,
    private qrVerifier: QrVerifierService,
    private themeService: ThemeService,
    private sc: ShoppingCartServiceService
  ) { }

  providerThemeName = environment.providerThemeName;
  quotesEnabled = environment.QUOTES_ENABLED;
  tenderEnabled = environment.TENDER_ENABLED;

  knowledge = environment.KNOWLEDGE_BASE_URL;
  knowledge_onboarding = environment.KB_ONBOARDING_GUIDELINES_URL;
  knowledge_guidelines = environment.KB_GUIDELNES_URL;
  registration = environment.REGISTRATION_FORM_URL;
  ticketing = environment.TICKETING_SYSTEM_URL;
  analyticsEnabled = environment.analyticsEnabled;
  analytics = environment.analytics;
  domeAbout = environment.DOME_ABOUT_LINK;
  domePublish = environment.DOME_PUBLISH_LINK;

  sellerRole = environment.SELLER_ROLE;
  orgAdminRole = environment.ORG_ADMIN_ROLE;
  certifierRole = environment.CERTIFIER_ROLE;

  langs: any[] = [];
  defaultLang: any;

  showCart = false;
  is_logged = false;
  showLogin = false;

  loggedAsOrg = false;
  isAdmin = false;

  loginInfo: any;
  orgs: any[] = [];

  username = '';
  email = '';
  usercharacters = '';

  roles: string[] = [];

  isNavBarOpen = false;
  flagDropdownOpen = false;
  themeDropdownOpen = false;
  isWorkspace = false;
  activeEditor: 'offer' | 'productSpec' | 'serviceSpec' | 'resourceSpec' | 'usageSpec' | 'catalog' | null = null;
  get isOfferEditorActive(): boolean { return this.activeEditor === 'offer'; }

  private get inventoryDetailKind(): 'products' | 'services' | 'resources' | null {
    const segments = this.router.parseUrl(this.router.url).root.children['primary']?.segments.map(segment => segment.path) ?? [];
    if (segments[0] !== 'product-inventory') return null;
    if (segments.length === 2) return 'products';
    if (segments.length === 3 && (segments[1] === 'services' || segments[1] === 'resources')) return segments[1];
    return null;
  }

  get backLabelKey(): string {
    const kind = this.inventoryDetailKind;
    if (kind) {
      const parent = this.router.parseUrl(this.router.url).queryParams['productId'];
      return parent && kind !== 'products' ? 'PRODUCT_INVENTORY._back_to_product' : 'PRODUCT_INVENTORY._back_to_' + kind;
    }
    switch (this.activeEditor) {
      case 'offer':        return 'CREATE_OFFER._back_to_offers';
      case 'productSpec':  return 'OFFERINGS._back_to_product_specs';
      case 'serviceSpec':  return 'OFFERINGS._back_to_service_specs';
      case 'resourceSpec': return 'OFFERINGS._back_to_resource_specs';
      case 'usageSpec':    return 'OFFERINGS._back_to_usage_specs';
      case 'catalog':      return 'OFFERINGS._back_to_catalogues';
      default:             return 'OFFERINGS._back_to_marketplace';
    }
  }
  private workspaceRoutes = [
    '/profile',
    '/my-offerings',
    '/admin',
    '/product-orders',
    '/quote-list',
    '/tenders',
    '/analytics',
    '/product-inventory'
  ];

  cartCount = 0;
  scrolled = false;

  qrWindow: Window | null = null;
  statePair = '';

  currentTheme: ThemeConfig | null = null;
  headerLinks: NavLink[] = [];
  themeAuthUrls?: ThemeAuthUrlsConfig;
  themeMode: ThemeMode = ThemeMode.System;
  protected readonly ThemeMode = ThemeMode;

  private themeSubscription: Subscription = new Subscription();
  private destroy$ = new Subject<void>();

  get colorSchemeSelectorEnabled(): boolean {
    return this.currentTheme?.features?.colorSchemeSelector === true;
  }

  get themeModeIcon() {
    switch (this.themeMode) {
      case ThemeMode.Light: return this.lightIcon;
      case ThemeMode.Dark: return this.darkIcon;
      default: return this.systemIcon;
    }
  }

  setThemeMode(mode: ThemeMode): void {
    this.themeService.setThemeMode(mode);
    this.themeDropdownOpen = false;
  }

  toggleThemeDropdown(event: Event): void {
    event.stopPropagation();
    this.themeDropdownOpen = !this.themeDropdownOpen;
  }

  @HostListener('window:scroll')
  onScroll() {
    this.scrolled = window.scrollY > 10;
  }

  @HostListener('document:click')
  onClick() {
    if (this.showCart) {
      this.showCart = false;
      this.cdr.detectChanges();
    }
    if (this.isNavBarOpen) {
      this.isNavBarOpen = false;
    }
    if (this.themeDropdownOpen) {
      this.themeDropdownOpen = false;
    }
  }

  @HostListener('window:resize')
  onResize() {
    if (this.isNavBarOpen) {
      this.navbarbutton?.nativeElement.blur();
      this.isNavBarOpen = false;
    }
  }

  ngDoCheck(): void {
    if (this.qrWindow && this.qrWindow.closed) {
      this.qrVerifier.stopChecking(this.qrWindow);
      this.qrWindow = null;
    }
  }

  ngOnInit(): void {
    this.langs = this.translate.getLangs();
    const currLang = this.localStorage.getItem('current_language');
    this.defaultLang = currLang ?? this.translate.getDefaultLang();

    this.themeSubscription = this.themeService.currentTheme$.subscribe(theme => {
      this.currentTheme = theme;
      this.themeAuthUrls = theme?.authUrls;

      const links = theme?.links?.headerLinks || [];
      this.headerLinks = this.resolveLinksEnv(links);

      if (theme?.links) {
        theme.links.headerLinks = this.headerLinks;
      }
    });

    this.themeService.themeMode$.pipe(takeUntil(this.destroy$)).subscribe(mode => {
      this.themeMode = mode;
      this.cdr.detectChanges();
    });

    this.hydrateLoginFromStorage();

    this.sc.cart$.pipe(takeUntil(this.destroy$)).subscribe(cart => {
      this.cartCount = cart.length;
      this.cdr.detectChanges();
    });

    this.eventMessage.messages$.pipe(takeUntil(this.destroy$)).subscribe(ev => {
      if (ev.type === 'ToggleCartDrawer') {
        this.showCart = false;
        this.cdr.detectChanges();
      }

      if (ev.type === 'LoginProcess') {
        this.hydrateLoginFromStorage();
      }

      if ((ev.type === 'SellerCreateOffer' && ev.value === true) || ev.type === 'SellerUpdateOffer') {
        this.activeEditor = 'offer';
        this.cdr.detectChanges();
      }
      if ((ev.type === 'SellerCreateProductSpec' && ev.value === true) || ev.type === 'SellerUpdateProductSpec') {
        this.activeEditor = 'productSpec';
        this.cdr.detectChanges();
      }
      if ((ev.type === 'SellerCreateServiceSpec' && ev.value === true) || ev.type === 'SellerUpdateServiceSpec') {
        this.activeEditor = 'serviceSpec';
        this.cdr.detectChanges();
      }
      if ((ev.type === 'SellerCreateResourceSpec' && ev.value === true) || ev.type === 'SellerUpdateResourceSpec') {
        this.activeEditor = 'resourceSpec';
        this.cdr.detectChanges();
      }
      if ((ev.type === 'CreateUsageSpec' && ev.value === true) || ev.type === 'UpdateUsageSpec') {
        this.activeEditor = 'usageSpec';
        this.cdr.detectChanges();
      }
      if ((ev.type === 'SellerCatalogCreate' && ev.value === true) || ev.type === 'SellerCatalogUpdate') {
        this.activeEditor = 'catalog';
        this.cdr.detectChanges();
      }
      if ((ev.type === 'SellerOffer' || ev.type === 'SellerProductSpec' || ev.type === 'SellerServiceSpec'
        || ev.type === 'SellerResourceSpec' || ev.type === 'UsageSpecList' || ev.type === 'SellerCatalog') && ev.value === true) {
        this.activeEditor = null;
        this.cdr.detectChanges();
      }
    });

    this.isWorkspace = this.workspaceRoutes.some(r => this.router.url.startsWith(r));
    this.router.events
      .pipe(takeUntil(this.destroy$), filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe(ev => {
        this.isWorkspace = this.workspaceRoutes.some(r => ev.urlAfterRedirects.startsWith(r));
        if (!ev.urlAfterRedirects.startsWith('/my-offerings')) {
          this.activeEditor = null;
        }
        this.cdr.detectChanges();
        setTimeout(() => initFlowbite(), 0);
      });

    initFlowbite();
  }

  ngAfterViewInit(): void {
    initFlowbite();
  }

  ngOnDestroy(): void {
    this.qrWindow?.close();
    this.qrWindow = null;

    this.themeSubscription.unsubscribe();

    this.destroy$.next();
    this.destroy$.complete();
  }


  private resolveLinksEnv(links: NavLink[]): NavLink[] {
    const walk = (arr: NavLink[]): NavLink[] =>
      arr.map(link => {
        const out: NavLink = { ...link };
        if ((link as any).environmentName) {
          out.url = (environment as any)[(link as any).environmentName] || '';
        }
        if (link.children?.length) {
          out.children = walk(link.children);
        }
        return out;
      });

    return walk(links);
  }

  private hydrateLoginFromStorage() {
    const aux = this.localStorage.getObject('login_items') as LoginInfo;

    if (JSON.stringify(aux) === '{}') {
      this.resetLoginState();
      return;
    }

    if (((aux.expire - moment().unix()) - 4) <= 0) {
      this.resetLoginState();
      return;
    }

    this.loginInfo = aux;
    this.is_logged = true;
    this.orgs = aux.organizations ?? [];

    this.isAdmin = (aux.roles ?? []).some(r => r.name === environment.ADMIN_ROLE);

    if (aux.logged_as === aux.id) {
      this.loggedAsOrg = false;
      this.username = aux.user;
      this.usercharacters = (aux.user?.slice(0, 2) || '').toUpperCase();
      this.email = aux.email;
      this.roles = (aux.roles ?? []).map(r => r.name);
    } else {
      const loggedOrg = this.orgs.find((o: any) => o.id === aux.logged_as);
      this.loggedAsOrg = true;
      this.username = loggedOrg?.name ?? '';
      this.usercharacters = (this.username.slice(0, 2) || '').toUpperCase();
      this.email = loggedOrg?.description ?? '';
      this.roles = (loggedOrg?.roles ?? []).map((r: any) => r.name);
    }

    this.cdr.detectChanges();
  }

  private resetLoginState() {
    this.is_logged = false;
    this.isAdmin = false;
    this.loggedAsOrg = false;
    this.loginInfo = null;
    this.orgs = [];
    this.roles = [];
    this.username = '';
    this.email = '';
    this.usercharacters = '';
    this.cdr.detectChanges();
  }

  goToCatalogSearch(id: any) {
    this.router.navigate(['/search/catalogue', id]);
  }

  goToResources() {
    const targetUrl = environment.KNOWLEDGE_BASE_URL || environment.KB_GUIDELNES_URL;
    if (!targetUrl) return;

    window.open(targetUrl, '_blank', 'noopener');
  }

  goTo(path: string, dropdownMenuId?: string) {
    this.closeUserDropdown();

    if (dropdownMenuId) {
      this.closeDropdown(dropdownMenuId);
    }

    this.router.navigate([path]);
  }

  onWorkspaceBackClick() {
    const kind = this.inventoryDetailKind;
    if (kind) {
      const query = this.router.parseUrl(this.router.url).queryParams;
      const queryParams = { view: query['view'] };
      if (kind !== 'products' && query['productId']) {
        this.router.navigate(['/product-inventory', query['productId']], { queryParams });
      } else {
        this.router.navigate(['/product-inventory'], { queryParams: { ...queryParams, section: kind } });
      }
      return;
    }
    switch (this.activeEditor) {
      case 'offer':
        this.eventMessage.emitLeaveOfferEditorRequest();
        break;
      case 'productSpec':
        this.eventMessage.emitLeaveProductSpecEditorRequest();
        break;
      case 'serviceSpec':
        this.eventMessage.emitLeaveServiceSpecEditorRequest();
        break;
      case 'resourceSpec':
        this.eventMessage.emitLeaveResourceSpecEditorRequest();
        break;
      case 'usageSpec':
        this.eventMessage.emitLeaveUsageSpecEditorRequest();
        break;
      case 'catalog':
        this.eventMessage.emitSellerCatalog(true);
        break;
      default:
        this.goTo('/dashboard');
    }
  }

  toggleCartDrawer() {
    this.showCart = !this.showCart;
    this.cdr.detectChanges();
  }

  toggleNavBar() {
    this.isNavBarOpen = !this.isNavBarOpen;
  }

  switchLanguage(language: string) {
    this.translate.use(language);
    this.localStorage.setItem('current_language', language);
    this.defaultLang = language;
  }

  async logout() {
    this.closeUserDropdown();
    this.localStorage.setObject('login_items', {});
    this.resetLoginState();

    if (this.router.url === '/dashboard') {
      window.location.reload();
    } else {
      this.router.navigate(['/dashboard']);
    }

    await this.loginService.logout();
    this.cdr.detectChanges();
  }

  changeSession(idx: number, exitOrgLogin: boolean) {
    this.closeUserDropdown();

    const aux = this.localStorage.getObject('login_items') as LoginInfo;
    if (JSON.stringify(aux) === '{}') return;

    if (exitOrgLogin) {
      this.loginInfo = {
        id: aux.id,
        user: aux.user,
        email: aux.email,
        token: aux.token,
        expire: aux.expire,
        partyId: aux.partyId,
        roles: aux.roles,
        organizations: aux.organizations,
        logged_as: aux.id
      };

      this.localStorage.setObject('login_items', this.loginInfo);
      this.eventMessage.emitChangedSession(this.loginInfo);
      this.hydrateLoginFromStorage();
      initFlowbite();
      return;
    }

    const org = this.orgs[idx];
    if (!org) return;

    this.loginInfo = {
      id: aux.id,
      user: aux.user,
      email: aux.email,
      token: aux.token,
      expire: aux.expire,
      partyId: aux.partyId,
      roles: aux.roles,
      organizations: aux.organizations,
      logged_as: org.id
    };

    this.localStorage.setObject('login_items', this.loginInfo);
    this.eventMessage.emitChangedSession(this.loginInfo);
    this.hydrateLoginFromStorage();
    initFlowbite();
  }

  hideDropdown(dropdownId: string) {
    this.closeUserDropdown();
    const dropdown = document.getElementById(dropdownId);
    dropdown?.classList.add('hidden');
  }

  closeUserDropdown() {
    const dropdown = document.getElementById('userDropdown');
    dropdown?.classList.add('hidden');
  }

  closeDropdown(id: string) {
    document.getElementById(id)?.classList.add('hidden');
  }

  openDropdown(id: string) {
    document.getElementById(id)?.classList.remove('hidden');
  }

  onLoginClick() {
    if (environment.SIOP_INFO.enabled === true && this.qrVerifier.intervalId === undefined) {
      this.statePair = uuid.v4();

      let verifierUrl =
        `${environment.SIOP_INFO.verifierHost}${environment.SIOP_INFO.verifierQRCodePath}` +
        `?state=${this.statePair}&client_id=${environment.SIOP_INFO.clientID}`;

      if (environment.SIOP_INFO.isRedirection) {
        const oldUrl = new URL(window.location.href);
        const newUrl = new URL(oldUrl.origin);
        newUrl.pathname = environment.SIOP_INFO.requestUri;

        const finalUrl = newUrl.toString();
        const nonce = uuid.v4();

        verifierUrl =
          `${verifierUrl}&response_type=code&request_uri=${finalUrl}` +
          `&scope=openid%20learcredential&nonce=${nonce}`;

        window.location.href = verifierUrl;
        return;
      }

      const originalUrl = new URL(environment.SIOP_INFO.callbackURL);
      const newUrl = new URL(window.location.href);

      newUrl.pathname = originalUrl.pathname;
      newUrl.search = originalUrl.search;

      const finalUrl = newUrl.toString();
      verifierUrl = `${verifierUrl}&client_callback=${finalUrl}`;

      this.qrWindow = this.qrVerifier.launchPopup(verifierUrl, 'Scan QR code', 500, 500);
      this.qrVerifier.pollServer(this.qrWindow, this.statePair);
      return;
    }

    if (environment.SIOP_INFO.enabled === false) {
      window.location.replace(`${environment.BASE_URL}/login`);
    }
  }

  protected readonly faCartShopping = faCartShopping;
  protected readonly faHandHoldingBox = faHandHoldingBox;
  protected readonly faAddressCard = faAddressCard;
  protected readonly faArrowRightFromBracket = faArrowRightFromBracket;
  protected readonly faBoxesStacked = faBoxesStacked;
  protected readonly faClipboardCheck = faClipboardCheck;
  protected readonly faBrain = faBrain;
  protected readonly faAnglesLeft = faAnglesLeft;
  protected readonly faUser = faUser;
  protected readonly faUsers = faUsers;
  protected readonly faCogs = faCogs;
  protected readonly faReceipt = faReceipt;
  protected readonly faRuler = faRuler;
  protected readonly faPieChart = faPieChart;
  protected readonly faBars = faBars;
  protected readonly lightIcon = faSun;
  protected readonly darkIcon = faMoon;
  protected readonly systemIcon = faDisplay;
  protected readonly faArrowRight = faArrowRight;
}
