import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CommonModule } from '@angular/common';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { RouterTestingModule } from '@angular/router/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { NEVER, Subject, of, throwError } from 'rxjs';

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
        { mediumType: 'postalAddress', characteristic: { city: 'Madrid', stateOrProvince: 'Madrid', postCode: '28001', street1: 'Calle Mayor 1', country: 'Spain' } }
      ]
    };
    component.profile = profile;
    component.loadProfileData(profile);

    expect(component.contactCards.length).toBe(1);
    expect(component.hasMediumType(component.contactCards[0], 'Email')).toBeTrue();
    expect(component.contactCards[0].characteristic.emailAddress).toBe('info@seller.example');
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

  it('shows a spinner and ignores repeated clicks while saving', () => {
    const response = new Subject<any>();
    const update = spyOn((component as any).accountService, 'updateOrgInfo').and.returnValue(response);
    spyOn(console, 'error');

    component.updateProfile();
    component.updateProfile();
    expect(update).toHaveBeenCalledTimes(1);
    expect(component.savingProfile).toBeTrue();

    response.error({ error: {} });
    expect(component.savingProfile).toBeFalse();
  });

  it('rejects logos that are not SVG or PNG before uploading them', () => {
    const upload = spyOn((component as any).attachmentService, 'uploadFile').and.returnValue(NEVER);
    const read = jasmine.createSpy('readAsDataURL');
    spyOn(window as any, 'FileReader').and.returnValue({ readAsDataURL: read });
    const drop = (file: File) => component.dropped([{
      relativePath: file.name,
      fileEntry: { isFile: true, isDirectory: false, name: file.name, file: (callback: (f: File) => void) => callback(file) }
    } as any], 'img');

    drop(new File(['x'], 'logo.jpg', { type: 'image/jpeg' }));
    expect(component.logoError).toBe('PROFILE._logo_invalid_type');
    expect(upload).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();

    drop(new File(['<svg/>'], 'logo.svg', { type: 'image/svg+xml' }));
    expect(component.logoError).toBe('');
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('decodes real images and rejects other content with an image extension', async () => {
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
    const renamedText = 'data:image/png;base64,' + btoa('this is not an image');

    await expectAsync(component.decodeImage(png)).toBeResolved();
    await expectAsync(component.decodeImage(renamedText)).toBeRejected();
  });

  it('does not upload a logo whose content is not an image', async () => {
    const upload = spyOn((component as any).attachmentService, 'uploadFile').and.returnValue(NEVER);
    spyOn(component, 'decodeImage').and.returnValue(Promise.reject());
    const reader: any = { readAsDataURL: () => reader.onload({ target: { result: 'data:image/png;base64,eA==' } }) };
    spyOn(window as any, 'FileReader').and.returnValue(reader);
    const file = new File(['x'], 'logo.png', { type: 'image/png' });

    component.dropped([{
      relativePath: file.name,
      fileEntry: { isFile: true, isDirectory: false, name: file.name, file: (callback: (f: File) => void) => callback(file) }
    } as any], 'img');
    await Promise.resolve();
    await Promise.resolve();

    expect(component.logoError).toBe('PROFILE._logo_invalid_type');
    expect(upload).not.toHaveBeenCalled();
  });

  it('previews a chosen logo and only uploads it when saving', async () => {
    const upload = spyOn((component as any).attachmentService, 'uploadFile').and.returnValue(of({ content: 'https://files.example/orglogo.png' }));
    const update = spyOn((component as any).accountService, 'updateOrgInfo').and.returnValue(NEVER);
    spyOn(component, 'decodeImage').and.returnValue(Promise.resolve());
    const dataUrl = 'data:image/png;base64,eA==';
    const reader: any = { readAsDataURL: () => reader.onload({ target: { result: dataUrl } }) };
    spyOn(window as any, 'FileReader').and.returnValue(reader);
    const file = new File(['x'], 'logo.png', { type: 'image/png' });

    component.dropped([{
      relativePath: file.name,
      fileEntry: { isFile: true, isDirectory: false, name: file.name, file: (callback: (f: File) => void) => callback(file) }
    } as any], 'img');
    await Promise.resolve();
    await Promise.resolve();

    expect(upload).not.toHaveBeenCalled();
    expect(component.imgPreview).toBe(dataUrl);
    expect(component.pendingLogo).not.toBeNull();

    component.updateProfile();

    expect(upload).toHaveBeenCalledTimes(1);
    expect(component.pendingLogo).toBeNull();
    const sent = update.calls.mostRecent().args[1] as any;
    expect(sent.partyCharacteristic).toContain({ name: 'logo', value: 'https://files.example/orglogo.png' });
  });

  it('does not save the profile when the logo upload fails', () => {
    spyOn((component as any).attachmentService, 'uploadFile').and.returnValue(throwError(() => ({ status: 500, error: {} })));
    const update = spyOn((component as any).accountService, 'updateOrgInfo').and.returnValue(NEVER);
    spyOn(console, 'error');
    component.pendingLogo = { content: { name: 'orglogo.png', data: 'eA==' }, contentType: 'image/png', isPublic: true };

    component.updateProfile();

    expect(update).not.toHaveBeenCalled();
    expect(component.savingProfile).toBeFalse();
    expect(component.pendingLogo).not.toBeNull();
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
