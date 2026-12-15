import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CommonModule } from '@angular/common';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { RouterTestingModule } from '@angular/router/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { NEVER } from 'rxjs';

import { OrgInfoComponent } from './org-info.component';

describe('OrgInfoComponent', () => {
  let component: OrgInfoComponent;
  let fixture: ComponentFixture<OrgInfoComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      schemas: [NO_ERRORS_SCHEMA],
      declarations: [OrgInfoComponent],
      imports: [CommonModule, HttpClientTestingModule, ReactiveFormsModule, RouterTestingModule, TranslateModule.forRoot()]
    })
    .compileComponents();
    
    fixture = TestBed.createComponent(OrgInfoComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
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

  it('lets an org admin choose the country while none is saved', () => {
    component.loadProfileData({ tradingName: 'Seller organization', partyCharacteristic: [] });
    component.loading = false;
    fixture.detectChanges();

    expect(component.countryLocked).toBeFalse();
    expect(fixture.nativeElement.querySelector('select[data-cy="orgCountry"]')).not.toBeNull();
  });

  it('shows the idm_id external reference as the organization identifier, whatever its position', () => {
    component.loadProfileData({
      tradingName: 'Seller organization',
      externalReference: [
        { externalReferenceType: 'website', name: 'https://seller.example' },
        { externalReferenceType: 'IDM_ID', name: 'did:elsi:VATES-B12345678' }
      ]
    });

    expect(component.vatNumber).toBe('VATES-B12345678');
  });

  it('leaves the organization identifier empty without an idm_id external reference', () => {
    component.loadProfileData({
      tradingName: 'Seller organization',
      externalReference: [{ externalReferenceType: 'website', name: 'https://seller.example' }]
    });

    expect(component.vatNumber).toBe('');
  });

  it('recognizes email and postal address mediums whatever their case', () => {
    const profile = {
      tradingName: 'Seller organization',
      contactMedium: [
        { mediumType: 'email', characteristic: { emailAddress: 'info@seller.example' } },
        { mediumType: 'postalAddress', characteristic: { city: 'Madrid', postCode: '28001', street1: 'Calle Mayor 1', country: 'Spain' } }
      ]
    };
    component.profile = profile;
    component.loadProfileData(profile);

    expect(component.contactCards.length).toBe(1);
    expect(component.hasMediumType(component.contactCards[0], 'Email')).toBeTrue();
    expect(component.contactCards[0].characteristic.emailAddress).toBe('info@seller.example');
    expect(component.addressForm.value).toEqual({ city: 'Madrid', postCode: '28001', street: 'Calle Mayor 1' });
  });

  it('loads phones whatever their case and keeps unclassified mediums out of the form', () => {
    const profile = {
      tradingName: 'Seller organization',
      contactMedium: [
        { mediumType: 'telephoneNumber', characteristic: { contactType: 'Office', phoneNumber: '+34600000000' } },
        { mediumType: 'Post', characteristic: { city: 'Lyon', street1: 'Rue 1' } }
      ]
    };
    component.profile = profile;
    component.loadProfileData(profile);

    expect(component.contactCards.length).toBe(1);
    expect(component.contactCards[0].characteristic.phoneNumber).toBe('+34600000000');
    expect(component.unclassifiedMediums).toEqual([profile.contactMedium[1]]);
  });

  it('sends unclassified mediums back unchanged when saving', () => {
    const unknown = { mediumType: 'Post', preferred: false, characteristic: { city: 'Lyon', street1: 'Rue 1' } };
    const profile = {
      tradingName: 'Seller organization',
      contactMedium: [
        { mediumType: 'TelephoneNumber', characteristic: { contactType: 'Office', phoneNumber: '+34600000000' } },
        unknown
      ]
    };
    component.profile = profile;
    component.loadProfileData(profile);
    const update = spyOn((component as any).accountService, 'updateOrgInfo').and.returnValue(NEVER);

    component.updateProfile();

    const sent = update.calls.mostRecent().args[1] as any;
    expect(sent.contactMedium.length).toBe(2);
    expect(sent.contactMedium[0]).toEqual(jasmine.objectContaining({ mediumType: 'TelephoneNumber' }));
    expect(sent.contactMedium[1]).toEqual(unknown);
  });

  it('should require a title before saving a contact medium', () => {
    component.emailSelected = true;
    component.addressSelected = false;
    component.phoneSelected = false;
    component.mediumForm.patchValue({
      email: 'support@example.com'
    });

    component.saveMedium();

    expect(component.mediumForm.get('contactTitle')?.invalid).toBeTrue();
    expect(component.contactmediums.length).toBe(0);
  });

  it('should save the contact medium title as contactType', () => {
    component.emailSelected = true;
    component.addressSelected = false;
    component.phoneSelected = false;
    component.mediumForm.patchValue({
      contactTitle: 'Support',
      email: 'support@example.com'
    });

    component.saveMedium();

    expect(component.contactmediums.length).toBe(1);
    expect(component.contactmediums[0].characteristic.contactType).toBe('Support');
  });

  it('should not repeat the phone title in the info column', () => {
    component.loading = false;
    component.contactmediums = [{
      id: 'phone-1',
      mediumType: 'TelephoneNumber',
      preferred: false,
      characteristic: {
        contactType: 'Support',
        phoneNumber: '+34911222333'
      }
    }];

    fixture.detectChanges();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Support');
    expect(text).toContain('+34911222333');
    expect(text).not.toContain('(Support) +34911222333');
  });
});
