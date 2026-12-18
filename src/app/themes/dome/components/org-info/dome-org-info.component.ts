import { Component, forwardRef, inject } from '@angular/core';
import { AbstractControl, ControlContainer, FormControl, FormGroup, FormGroupDirective, Validators } from '@angular/forms';
import { v4 as uuidv4 } from 'uuid';
import { OrgInfoComponent } from 'src/app/pages/user-profile/profile-sections/org-info/org-info.component';

const ADDRESS_FIELDS = ['city', 'stateOrProvince', 'postCode', 'street'];

/**
 * DOME version of the organization form. Organizations come from DOME onboarding, so:
 * - the name and the country can't change once they have a value;
 * - the website is mandatory;
 * - the address is edited inline, is mandatory and uses the organization country;
 * - at least one email contact is mandatory.
 * It reuses the default form and its sections, replacing only the company details.
 */
@Component({
  selector: 'dome-org-info',
  templateUrl: './dome-org-info.component.html',
  providers: [{ provide: OrgInfoComponent, useExisting: forwardRef(() => DomeOrgInfoComponent) }]
})
export class DomeOrgInfoComponent extends OrgInfoComponent {
  /** Country saved in the organization; once saved it can't be changed. */
  savedCountry: string = '';
  addressMediumId: string | null = null;
  addressForm = new FormGroup({
    city: new FormControl('', [Validators.required, Validators.maxLength(250)]),
    stateOrProvince: new FormControl('', [Validators.required, Validators.maxLength(250)]),
    postCode: new FormControl('', [Validators.required, Validators.maxLength(250)]),
    street: new FormControl('', [Validators.required, Validators.maxLength(1000)]),
  }, { validators: (group: AbstractControl) => this.completeAddressValidator(group) });

  override ngOnInit() {
    this.profileForm.controls['website'].addValidators([Validators.required, Validators.pattern(/\S/)]);
    super.ngOnInit();
  }

  get nameLocked(): boolean {
    return this.isReadOnly || !!this.profile?.tradingName;
  }

  get countryLocked(): boolean {
    return this.isReadOnly || !!this.savedCountry;
  }

  /** The organization needs at least one email contact. */
  get hasEmailContact(): boolean {
    return this.contactmediums.some(medium =>
      this.hasMediumType(medium, 'Email') && String(medium?.characteristic?.emailAddress ?? '').trim() !== '');
  }

  override get canSaveProfile(): boolean {
    return super.canSaveProfile && this.addressForm.valid && this.hasEmailContact;
  }

  override loadProfileData(profile: any) {
    super.loadProfileData(profile);
    const country = (profile.partyCharacteristic ?? []).find((item: any) => item.name === 'country');
    this.savedCountry = country?.value ?? '';
    this.loadAddressForm();
  }

  protected override sendProfileUpdate() {
    this.syncAddressMedium();
    super.sendProfileUpdate();
  }

  /** The address is mandatory and must be complete; values made only of spaces count as empty. */
  completeAddressValidator(group: AbstractControl) {
    const values = ADDRESS_FIELDS.map(field => String(group.get(field)?.value ?? '').trim());
    const filled = values.filter(value => value !== '').length;
    if (filled === values.length) {
      return null;
    }
    return filled === 0 ? { addressRequired: true } : { incompleteAddress: true };
  }

  /** Whether a required address field is empty, once it was visited or other address fields are filled. */
  addressFieldMissing(field: string): boolean {
    const control = this.addressForm.get(field);
    return String(control?.value ?? '').trim() === '' &&
      (!!control?.touched || this.addressForm.hasError('incompleteAddress'));
  }

  /** Loads the first postal address into the inline address form. */
  loadAddressForm() {
    const medium = this.contactmediums.find(item => this.hasMediumType(item, 'PostalAddress'));
    this.addressMediumId = medium ? medium.id : null;
    this.addressForm.reset({
      city: medium?.characteristic?.city ?? '',
      stateOrProvince: medium?.characteristic?.stateOrProvince ?? '',
      postCode: medium?.characteristic?.postCode ?? '',
      street: medium?.characteristic?.street1 ?? ''
    });
  }

  /** Writes the inline address back to its postal address medium, using the organization country. */
  syncAddressMedium() {
    if (this.addressForm.pristine) {
      return;
    }
    const city = this.addressForm.value.city?.trim() ?? '';
    const stateOrProvince = this.addressForm.value.stateOrProvince?.trim() ?? '';
    const postCode = this.addressForm.value.postCode?.trim() ?? '';
    const street1 = this.addressForm.value.street?.trim() ?? '';
    const countryCode = this.profileForm.value.country ?? '';
    const country = this.euCountries.find(item => item.code == countryCode)?.name ?? countryCode;
    const index = this.contactmediums.findIndex(item => item.id === this.addressMediumId);
    if (index !== -1) {
      const current = this.contactmediums[index];
      this.contactmediums[index] = {
        ...current,
        characteristic: { ...current.characteristic, city, stateOrProvince, postCode, street1, country }
      };
    } else if (city !== '' || stateOrProvince !== '' || postCode !== '' || street1 !== '') {
      const id = uuidv4();
      this.contactmediums.push({
        id,
        mediumType: 'PostalAddress',
        preferred: false,
        characteristic: { contactType: 'PostalAddress', city, country, postCode, stateOrProvince, street1 }
      });
      this.addressMediumId = id;
    }
  }
}

/** DOME company details: name and country locked once set, website required and the inline address. */
@Component({
  selector: 'dome-org-company-details',
  templateUrl: './dome-org-company-details.component.html',
  viewProviders: [{ provide: ControlContainer, useExisting: FormGroupDirective }],
  host: { class: 'contents' }
})
export class DomeOrgCompanyDetailsComponent {
  readonly org = inject(OrgInfoComponent) as DomeOrgInfoComponent;

  readonly addressFields = [
    { id: 'orgCity', control: 'city', label: 'PROFILE._city' },
    { id: 'orgStateOrProvince', control: 'stateOrProvince', label: 'PROFILE._state' },
    { id: 'orgPostCode', control: 'postCode', label: 'PROFILE._postal_code' },
    { id: 'orgStreet', control: 'street', label: 'PROFILE._street_name_number' }
  ] as const;
}
