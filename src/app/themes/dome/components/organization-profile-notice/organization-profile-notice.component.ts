import { HttpClient } from '@angular/common/http';
import { A11yModule } from '@angular/cdk/a11y';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { Subject, firstValueFrom } from 'rxjs';
import { filter, takeUntil } from 'rxjs/operators';
import moment from 'moment';
import { LoginInfo } from 'src/app/models/interfaces';
import { AccountServiceService } from 'src/app/services/account-service.service';
import { EventMessageService } from 'src/app/services/event-message.service';
import { LocalStorageService } from 'src/app/services/local-storage.service';
import { environment } from 'src/environments/environment';

interface OrganizationProfile {
  partyCharacteristic?: { name?: string; value?: unknown }[];
  contactMedium?: {
    mediumType?: string;
  }[];
}

interface PaymentInfo {
  gatewaysCount?: number | string | null;
}

interface OrganizationContext {
  key: string;
  partyId: string;
  name: string;
  canEdit: boolean;
}

@Component({
  selector: 'app-organization-profile-notice',
  standalone: true,
  imports: [A11yModule, RouterLink, TranslateModule],
  templateUrl: './organization-profile-notice.component.html',
  host: { '[attr.aria-busy]': 'checking' }
})
export class OrganizationProfileNoticeComponent implements OnInit, OnDestroy {
  isOpen = false;
  checking = false;
  canEdit = false;
  loadFailed = false;
  missingCountry = false;
  missingEmail = false;
  missingPaymentInfo = false;
  organizationName = '';

  private contextKey = '';
  private contextVersion = 0;
  private readonly contextChanged$ = new Subject<void>();
  private readonly destroy$ = new Subject<void>();

  constructor(
    private readonly localStorage: LocalStorageService,
    private readonly accountService: AccountServiceService,
    private readonly eventMessage: EventMessageService,
    private readonly router: Router,
    private readonly http: HttpClient
  ) {}

  ngOnInit(): void {
    this.eventMessage.messages$.pipe(takeUntil(this.destroy$)).subscribe(event => {
      if (event.type === 'LoginProcess' || event.type === 'ChangedSession') {
        void this.checkOrganization(event.type === 'LoginProcess');
      }
    });
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd),
      takeUntil(this.destroy$)
    ).subscribe(() => void this.checkOrganization());
    void this.checkOrganization();
  }

  ngOnDestroy(): void {
    this.contextKey = '';
    this.contextVersion++;
    this.destroy$.next();
    this.destroy$.complete();
    this.contextChanged$.complete();
  }

  dismiss(): void {
    this.isOpen = false;
  }

  async checkOrganization(force = false): Promise<void> {
    const context = this.getContext();
    const key = context?.key ?? '';
    if (!force && key === this.contextKey) return;

    const version = ++this.contextVersion;
    this.contextChanged$.next();
    this.contextKey = key;
    this.isOpen = false;
    this.checking = false;
    this.loadFailed = false;
    this.missingPaymentInfo = false;
    if (!context) return;

    this.checking = true;
    this.canEdit = context.canEdit;
    this.organizationName = context.name;
    try {
      const [profile, paymentInfo]: [OrganizationProfile, PaymentInfo] = await Promise.all([
        this.accountService.getOrgInfo(context.partyId),
        firstValueFrom(this.http.get<PaymentInfo>(`${environment.BASE_URL}/paymentInfo`).pipe(
          takeUntil(this.contextChanged$),
          takeUntil(this.destroy$)
        ))
      ]);
      if (!this.isCurrentContext(context.key, version)) return;
      this.missingCountry = !this.hasCountry(profile);
      this.missingEmail = !this.hasEmail(profile);
      this.missingPaymentInfo = Number(paymentInfo?.gatewaysCount ?? 0) === 0;
      this.isOpen = this.missingCountry || this.missingEmail || this.missingPaymentInfo;
    } catch {
      if (!this.isCurrentContext(context.key, version)) return;
      this.loadFailed = true;
      this.isOpen = true;
    } finally {
      if (this.isCurrentContext(context.key, version)) this.checking = false;
    }
  }

  private getContext(): OrganizationContext | null {
    const session = this.localStorage.getObject('login_items') as LoginInfo | null;
    if (!session?.id || !session.logged_as || !Number.isFinite(session.expire) || session.expire <= moment().unix() + 4 || session.logged_as === session.id) return null;
    const organization = session.organizations?.find(item => item.id === session.logged_as);
    if (!organization?.partyId) return null;
    const canEdit = (organization.roles ?? []).some((role: { name?: string }) => role.name === environment.ORG_ADMIN_ROLE);
    return {
      key: JSON.stringify([session.id, organization.id, organization.partyId, canEdit]),
      partyId: organization.partyId,
      name: organization.name || organization.id,
      canEdit
    };
  }

  private isCurrentContext(key: string, version: number): boolean {
    return this.contextVersion === version && this.contextKey === key && this.getContext()?.key === key;
  }

  private hasCountry(profile: OrganizationProfile): boolean {
    return (profile.partyCharacteristic ?? []).some(item =>
      item.name === 'country' && item.value !== undefined && item.value !== null
    );
  }

  private isEmailMedium(medium: NonNullable<OrganizationProfile['contactMedium']>[number]): boolean {
    return medium.mediumType?.toLowerCase() === 'email';
  }

  private hasEmail(profile: OrganizationProfile): boolean {
    return (profile.contactMedium ?? []).some(medium => this.isEmailMedium(medium));
  }
}
