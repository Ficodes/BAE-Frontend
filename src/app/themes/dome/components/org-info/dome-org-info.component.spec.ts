import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CommonModule } from '@angular/common';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { RouterTestingModule } from '@angular/router/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { NEVER } from 'rxjs';

import { DomeOrgCompanyDetailsComponent, DomeOrgInfoComponent } from './dome-org-info.component';
import { ORG_INFO_SECTIONS } from 'src/app/pages/user-profile/profile-sections/org-info/sections/org-info-sections';

describe('DomeOrgInfoComponent', () => {
  let component: DomeOrgInfoComponent;
  let fixture: ComponentFixture<DomeOrgInfoComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      schemas: [NO_ERRORS_SCHEMA],
      declarations: [DomeOrgInfoComponent, DomeOrgCompanyDetailsComponent, ...ORG_INFO_SECTIONS],
      imports: [CommonModule, HttpClientTestingModule, ReactiveFormsModule, RouterTestingModule, TranslateModule.forRoot()]
    })
    .compileComponents();
    
    fixture = TestBed.createComponent(DomeOrgInfoComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('locks the name once the organization has one', () => {
    component.loadProfileData({ tradingName: 'Seller organization' });
    component.profile = { tradingName: 'Seller organization' };

    expect(component.nameLocked).toBeTrue();
  });

  it('does not offer postal addresses as contacts, because the address is edited inline', () => {
    component.loading = false;
    component.openNewContact();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-cy="contactTypeEmail"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-cy="contactTypeAddress"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('input[data-cy="orgCity"]')).not.toBeNull();
  });

  it('locks the country saved as an organization characteristic', () => {
    component.loadProfileData({
      tradingName: 'Seller organization',
      partyCharacteristic: [{ name: 'country', value: 'ES' }]
    });
    component.loading = false;
    fixture.detectChanges();

    expect(component.countryLocked).toBeTrue();
    expect(fixture.nativeElement.querySelector('select[data-cy="orgCountry"]')).toBeNull();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('input[data-cy="orgCountry"]');
    expect(input.readOnly).toBeTrue();
    expect(input.value).toBe('Spain');
  });

  it('recognizes email and postal address mediums whatever their case', () => {
    const profile = {
      tradingName: 'Seller organization',
      contactMedium: [
        { mediumType: 'email', characteristic: { emailAddress: 'info@seller.example' } },
        { mediumType: 'postalAddress', characteristic: { city: 'Madrid', stateOrProvince: 'Madrid', postCode: '28001', street1: 'Calle Mayor 1', country: 'Spain' } }
      ]
    };
    component.profile = profile;
    component.loadProfileData(profile);

    component.loading = false;
    fixture.detectChanges();
    const cards = fixture.nativeElement.querySelectorAll('[data-cy="contactCard"]');
    expect(cards.length).toBe(1);
    expect(cards[0].textContent).toContain('info@seller.example');
    expect(component.addressForm.value).toEqual({ city: 'Madrid', stateOrProvince: 'Madrid', postCode: '28001', street: 'Calle Mayor 1' });
  });

  it('requires a complete address', () => {
    component.addressForm.setValue({ city: '', stateOrProvince: '', postCode: '', street: '' });
    expect(component.addressForm.valid).toBeFalse();
    expect(component.addressFieldMissing('city')).toBeFalse();
    component.addressForm.controls.city.markAsTouched();
    expect(component.addressFieldMissing('city')).toBeTrue();

    component.addressForm.setValue({ city: ' ', stateOrProvince: ' ', postCode: ' ', street: ' ' });
    expect(component.addressForm.valid).toBeFalse();

    component.addressForm.setValue({ city: 'Lyon', stateOrProvince: ' ', postCode: '69001', street: '' });
    expect(component.addressForm.hasError('incompleteAddress')).toBeTrue();
    expect(component.addressFieldMissing('stateOrProvince')).toBeTrue();
    expect(component.addressFieldMissing('street')).toBeTrue();
    expect(component.addressFieldMissing('city')).toBeFalse();

    component.addressForm.setValue({ city: 'Lyon', stateOrProvince: 'Rhône', postCode: '69001', street: 'Rue 1' });
    expect(component.addressForm.valid).toBeTrue();
  });

  it('requires the website and the country', () => {
    component.profileForm.patchValue({ name: 'Seller organization', website: '  ', country: '' });
    expect(component.profileForm.controls['website'].valid).toBeFalse();
    expect(component.profileForm.controls['country'].valid).toBeFalse();

    component.profileForm.controls['website'].markAsTouched();
    expect(component.profileFieldMissing('website')).toBeTrue();

    component.profileForm.patchValue({ website: 'https://seller.example', country: 'ES' });
    expect(component.profileForm.controls['website'].valid).toBeTrue();
    expect(component.profileForm.controls['country'].valid).toBeTrue();
  });

  it('requires at least one email contact before saving', () => {
    component.profileForm.patchValue({ name: 'Seller organization', website: 'https://seller.example', country: 'ES' });
    component.addressForm.setValue({ city: 'Madrid', stateOrProvince: 'Madrid', postCode: '28001', street: 'Calle Mayor 1' });
    component.contactmediums = [
      { id: 'phone-1', mediumType: 'TelephoneNumber', characteristic: { contactType: 'Office', phoneNumber: '+34600000000' } }
    ];
    expect(component.hasEmailContact).toBeFalse();
    expect(component.canSaveProfile).toBeFalse();

    component.contactmediums.push({ id: 'email-1', mediumType: 'email', characteristic: { contactType: 'Info', emailAddress: 'info@seller.example' } });
    expect(component.hasEmailContact).toBeTrue();
    expect(component.canSaveProfile).toBeTrue();
  });

  it('saves the state or province of the organization address', () => {
    const profile = {
      tradingName: 'Seller organization',
      contactMedium: [
        { mediumType: 'PostalAddress', characteristic: { city: 'Lyon', stateOrProvince: '', postCode: '69001', street1: 'Rue 1', country: 'France' } }
      ]
    };
    component.profile = profile;
    component.loadProfileData(profile);
    component.addressForm.controls.stateOrProvince.setValue('Rhône');
    component.addressForm.markAsDirty();
    const update = spyOn((component as any).accountService, 'updateOrgInfo').and.returnValue(NEVER);

    component.updateProfile();

    const sent = update.calls.mostRecent().args[1] as any;
    expect(sent.contactMedium[0].characteristic.stateOrProvince).toBe('Rhône');
  });
});
