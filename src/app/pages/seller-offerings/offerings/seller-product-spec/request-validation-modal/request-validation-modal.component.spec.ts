import { NO_ERRORS_SCHEMA, SimpleChange } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { TranslateModule } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';
import { AccountServiceService } from 'src/app/services/account-service.service';
import { LocalStorageService } from 'src/app/services/local-storage.service';
import { ProductSpecServiceService } from 'src/app/services/product-spec-service.service';
import { RequestValidationModalComponent } from './request-validation-modal.component';

describe('RequestValidationModalComponent', () => {
  let fixture: ComponentFixture<RequestValidationModalComponent>;
  let component: RequestValidationModalComponent;
  let prodSpecService: ProductSpecServiceService;

  const COMPLETE_ORG = {
    organizationName: 'Org',
    organizationVat: 'VAT-1',
    organizationAddress: 'Street 1',
    organizationCountry: 'ES',
    organizationWebsite: 'https://org.test',
    organizationEmail: 'org@org.test'
  };

  function el(cy: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(`[data-cy="${cy}"]`);
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [RequestValidationModalComponent],
      imports: [TranslateModule.forRoot(), HttpClientTestingModule],
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();
    spyOn(TestBed.inject(LocalStorageService), 'getObject').and.returnValue({});
    spyOn(TestBed.inject(AccountServiceService), 'getOrgInfo').and.returnValue(Promise.resolve({}));
    prodSpecService = TestBed.inject(ProductSpecServiceService);
    fixture = TestBed.createComponent(RequestValidationModalComponent);
    component = fixture.componentInstance;
    component.productSpec = { id: 'prod-1', name: 'Product' };
    component.selfAtt = { productSpecCharacteristicValue: [{ value: 'https://files.test/self.pdf' }] };
    component.additionalISOS = [{ name: 'Compliance:ISO 27001', url: 'https://files.test/iso.pdf' }];
    fixture.detectChanges();
  });

  it('should stay off screen and ignore clicks while closed', () => {
    const drawer = el('requestValidationDrawer')!;
    expect(drawer.classList).toContain('pointer-events-none');
    expect(drawer.querySelector('[role="dialog"]')!.classList).toContain('translate-x-full');
  });

  it('should slide in when opened', () => {
    component.showModal = true;
    fixture.detectChanges();
    const drawer = el('requestValidationDrawer')!;
    expect(drawer.classList).not.toContain('pointer-events-none');
    expect(drawer.querySelector('[role="dialog"]')!.classList).toContain('translate-x-0');
  });

  it('should list the evidence with translated types and missing documents', () => {
    component.selfAtt = null;
    fixture.detectChanges();
    const rows = fixture.nativeElement.querySelectorAll('[data-cy="requestValidationEvidence"]');
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('REQUEST_VALIDATION._type_self_attestation');
    expect(rows[0].textContent).toContain('REQUEST_VALIDATION._not_provided');
    expect(rows[1].textContent).toContain('ISO 27001');
    const download = rows[1].querySelector('[data-cy="requestValidationDownload"]');
    expect(download.getAttribute('href')).toBe('https://files.test/iso.pdf');
    expect(download.textContent).toContain('REQUEST_VALIDATION._download');
    expect(download.textContent).not.toContain('https://files.test/iso.pdf');
  });

  it('should block the request and warn while organization info is missing', () => {
    component.organizationInfo = { ...COMPLETE_ORG, organizationVat: '' };
    fixture.detectChanges();
    expect(el('requestValidationMissingOrg')).not.toBeNull();
    expect((el('requestValidationSubmit') as HTMLButtonElement).disabled).toBeTrue();
    expect(fixture.nativeElement.querySelectorAll('[data-cy="requestValidationOrgField"]').length).toBe(6);

    component.organizationInfo = { ...COMPLETE_ORG };
    fixture.detectChanges();
    expect(el('requestValidationMissingOrg')).toBeNull();
    expect((el('requestValidationSubmit') as HTMLButtonElement).disabled).toBeFalse();
  });

  it('should send the product spec and close on success', () => {
    const request = spyOn(prodSpecService, 'requestComplianceCertificate').and.returnValue(of({}) as any);
    const close = spyOn(component.closeModal, 'emit');
    component.organizationInfo = { ...COMPLETE_ORG };

    component.submitRequestValidation();

    expect(request).toHaveBeenCalledWith({ id: 'prod-1', name: 'Product' });
    expect(close).toHaveBeenCalled();
    expect(component.requestValidationLoading).toBeFalse();
  });

  it('should show the error and stay open when the request fails', () => {
    spyOn(prodSpecService, 'requestComplianceCertificate').and.returnValue(throwError(() => ({ error: { error: 'Boom' } })));
    const close = spyOn(component.closeModal, 'emit');
    component.organizationInfo = { ...COMPLETE_ORG };

    component.submitRequestValidation();
    fixture.detectChanges();

    expect(close).not.toHaveBeenCalled();
    expect(el('requestValidationError')!.textContent).toContain('REQUEST_VALIDATION._request_error');
  });

  it('should report the request as in progress when it succeeds', () => {
    spyOn(prodSpecService, 'requestComplianceCertificate').and.returnValue(of({}) as any);
    const requested = spyOn(component.validationRequested, 'emit');
    component.organizationInfo = { ...COMPLETE_ORG };

    component.submitRequestValidation();

    expect(requested).toHaveBeenCalledWith(jasmine.any(String));
  });

  it('should explain and report it when a validation was already requested', () => {
    spyOn(prodSpecService, 'requestComplianceCertificate').and.returnValue(throwError(() => ({ status: 409, error: { error: 'Product specification validation already in progress' } })));
    const requested = spyOn(component.validationRequested, 'emit');
    const close = spyOn(component.closeModal, 'emit');
    component.organizationInfo = { ...COMPLETE_ORG };

    component.submitRequestValidation();
    fixture.detectChanges();

    expect(requested).toHaveBeenCalledWith(null);
    expect(close).not.toHaveBeenCalled();
    expect(el('requestValidationError')!.textContent).toContain('REQUEST_VALIDATION._already_requested');
  });

  it('should not report a validation in progress when the request fails', () => {
    spyOn(prodSpecService, 'requestComplianceCertificate').and.returnValue(throwError(() => ({ status: 500, error: { error: 'Boom' } })));
    const requested = spyOn(component.validationRequested, 'emit');
    component.organizationInfo = { ...COMPLETE_ORG };

    component.submitRequestValidation();

    expect(requested).not.toHaveBeenCalled();
  });

  it('should clear a previous error when opened again', () => {
    component.requestValidationError = 'old';
    component.showModal = true;
    component.ngOnChanges({ showModal: new SimpleChange(false, true, false) });
    expect(component.requestValidationError).toBe('');
  });

  it('should find the email and postal address whatever the case of their type', () => {
    const info = (component as any).mapOrganizationInfo({
      tradingName: 'Seller organization',
      contactMedium: [
        { mediumType: 'email', characteristic: { emailAddress: 'info@seller.example' } },
        { mediumType: 'postalAddress', characteristic: { street1: 'Calle Mayor 1', postCode: '28001', city: 'Madrid', stateOrProvince: 'Madrid' } }
      ]
    });

    expect(info.organizationEmail).toBe('info@seller.example');
    expect(info.organizationAddress).toBe('Calle Mayor 1, 28001, Madrid, Madrid');
  });
});
