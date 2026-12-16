import { Component, Input, inject } from '@angular/core';
import { ControlContainer, FormGroupDirective } from '@angular/forms';
import { OrgInfoComponent } from '../org-info.component';

/**
 * Sections of the organization form. They show the state of the organization form that hosts
 * them (OrgInfoComponent, or a theme component extending it), so a theme can build its own form
 * from these sections and replace only the ones it needs to change.
 */

/** Lets fields bound with formControlName join the profile form of the host template. */
const PROFILE_FORM_CONTAINER = [{ provide: ControlContainer, useExisting: FormGroupDirective }];

/** Title of the page and organization type. */
@Component({
  selector: 'org-info-header',
  templateUrl: './org-info-header.component.html',
  host: { class: 'contents' }
})
export class OrgInfoHeaderComponent {
  readonly org = inject(OrgInfoComponent);
}

/** Name, identifier, website and country. Must be placed inside the profile form. */
@Component({
  selector: 'org-company-details',
  templateUrl: './org-company-details.component.html',
  viewProviders: PROFILE_FORM_CONTAINER,
  host: { class: 'contents' }
})
export class OrgCompanyDetailsComponent {
  readonly org = inject(OrgInfoComponent);
}

/** Data space settings, logo and description. Must be placed inside the profile form. */
@Component({
  selector: 'org-company-extras',
  templateUrl: './org-company-extras.component.html',
  viewProviders: PROFILE_FORM_CONTAINER,
  host: { class: 'contents' }
})
export class OrgCompanyExtrasComponent {
  readonly org = inject(OrgInfoComponent);
}

/** Link to the credential issuer. */
@Component({
  selector: 'org-credentials',
  templateUrl: './org-credentials.component.html',
  host: { class: 'contents' }
})
export class OrgCredentialsComponent {
  readonly org = inject(OrgInfoComponent);
}

export type OrgContactType = 'email' | 'phone' | 'address';

/**
 * Contact cards, new contact form and edit window. Content projected with the
 * `contactsTitleSuffix` attribute goes after the title; other content goes under the description.
 */
@Component({
  selector: 'org-contacts',
  templateUrl: './org-contacts.component.html',
  host: { class: 'contents' }
})
export class OrgContactsComponent {
  readonly org = inject(OrgInfoComponent);

  /** Contact types offered in the new contact form and shown as cards. */
  @Input() types: OrgContactType[] = ['email', 'phone', 'address'];

  readonly contactTypeLabels: Record<OrgContactType, string> = {
    email: 'PROFILE._email',
    phone: 'PROFILE._phone_number',
    address: 'PROFILE._postal_address'
  };

  get cards(): any[] {
    return this.org.contactCards.filter(medium => {
      const type = this.typeOf(medium);
      return type !== null && this.types.includes(type);
    });
  }

  typeOf(medium: any): OrgContactType | null {
    if (this.org.hasMediumType(medium, 'Email')) return 'email';
    if (this.org.hasMediumType(medium, 'TelephoneNumber')) return 'phone';
    if (this.org.hasMediumType(medium, 'PostalAddress')) return 'address';
    return null;
  }
}

/** Save button and the messages shown after saving. */
@Component({
  selector: 'org-save-bar',
  templateUrl: './org-save-bar.component.html',
  host: { class: 'contents' }
})
export class OrgSaveBarComponent {
  readonly org = inject(OrgInfoComponent);
}

export const ORG_INFO_SECTIONS = [
  OrgInfoHeaderComponent,
  OrgCompanyDetailsComponent,
  OrgCompanyExtrasComponent,
  OrgCredentialsComponent,
  OrgContactsComponent,
  OrgSaveBarComponent
];
