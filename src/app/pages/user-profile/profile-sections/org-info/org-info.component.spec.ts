import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CommonModule } from '@angular/common';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { RouterTestingModule } from '@angular/router/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { NEVER, Subject, of, throwError } from 'rxjs';

import { OrgInfoComponent } from './org-info.component';
import { ORG_INFO_SECTIONS } from './sections/org-info-sections';

describe('OrgInfoComponent', () => {
  let component: OrgInfoComponent;
  let fixture: ComponentFixture<OrgInfoComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      schemas: [NO_ERRORS_SCHEMA],
      declarations: [OrgInfoComponent, ...ORG_INFO_SECTIONS],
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

  it('lets an org admin edit the name and the saved country', () => {
    component.loadProfileData({
      tradingName: 'Seller organization',
      partyCharacteristic: [{ name: 'country', value: 'ES' }]
    });
    component.loading = false;
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('select[data-cy="orgCountry"]')).not.toBeNull();
    expect((fixture.nativeElement.querySelector('input#name') as HTMLInputElement).readOnly).toBeFalse();
  });

  it('keeps the website optional', () => {
    component.profileForm.patchValue({ name: 'Seller organization', website: '', country: 'ES' });

    expect(component.profileForm.valid).toBeTrue();
  });

  it('shows postal addresses as contacts, whatever the case of their type', () => {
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
    component.openNewContact();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('[data-cy="contactCard"]').length).toBe(2);
    expect(fixture.nativeElement.textContent).toContain('Calle Mayor 1, 28001 (Madrid) Madrid, Spain');
    expect(fixture.nativeElement.querySelector('[data-cy="contactTypeAddress"]')).not.toBeNull();
  });

  it('adds a postal address from the new contact form', () => {
    component.onTypeChange({ target: { value: 'address' } });
    component.mediumForm.patchValue({
      contactTitle: 'Office',
      country: 'Spain',
      city: 'Madrid',
      stateOrProvince: 'Madrid',
      postCode: '28001',
      street: 'Calle Mayor 1'
    });

    component.saveMedium();

    expect(component.contactmediums.length).toBe(1);
    expect(component.contactmediums[0].mediumType).toBe('PostalAddress');
    expect(component.contactmediums[0].characteristic).toEqual(jasmine.objectContaining({ country: 'Spain', stateOrProvince: 'Madrid', street1: 'Calle Mayor 1' }));
  });

  it('does not require any contact to save', () => {
    component.profileForm.patchValue({ name: 'Seller organization', country: 'ES' });
    component.contactmediums = [];

    expect(component.canSaveProfile).toBeTrue();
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
