import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { CreateProductSpecComponent } from './create-product-spec.component';
import { TranslateModule } from '@ngx-translate/core';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { of, Subject, throwError } from 'rxjs';
import { environment } from 'src/environments/environment';
import { ProductSpecServiceService } from 'src/app/services/product-spec-service.service';
import { AttachmentServiceService } from 'src/app/services/attachment-service.service';
import { EventMessageService } from 'src/app/services/event-message.service';
import { MarkdownTextareaComponent } from 'src/app/shared/forms/markdown-textarea/markdown-textarea.component';

describe('CreateProductSpecComponent', () => {
  let component: CreateProductSpecComponent;
  let fixture: ComponentFixture<CreateProductSpecComponent>;
  let prodSpecService: ProductSpecServiceService;
  let attachmentService: AttachmentServiceService;
  let eventMessage: EventMessageService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [CreateProductSpecComponent],
      imports: [TranslateModule.forRoot(), FormsModule, ReactiveFormsModule, HttpClientTestingModule, RouterTestingModule, MarkdownTextareaComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(CreateProductSpecComponent);
    component = fixture.componentInstance;
    prodSpecService = TestBed.inject(ProductSpecServiceService);
    attachmentService = TestBed.inject(AttachmentServiceService);
    eventMessage = TestBed.inject(EventMessageService);
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  for (const viewport of [1920, 1280, 375]) {
    for (const editMode of [false, true]) {
      it(`should keep detail tables and their menus within ${viewport}px in ${editMode ? 'edit' : 'create'} mode`, () => {
        // Resize Karma's browser frame so layout and media queries use the real
        // viewport width, rather than only narrowing the table's parent.
        const frame = window.frameElement as HTMLIFrameElement;
        const originalWidth = frame.style.width;
        try {
          frame.style.width = `${viewport}px`;
          expect(window.innerWidth).toBe(viewport);
          component.isEditMode = editMode;
          component.currentStep = 1;
          const samples = [
            { name: 'Normal name', description: 'A normal description with spaces.' },
            { name: 'K'.repeat(100), description: 'Normal description' },
            { name: 'Normal name', description: 'X'.repeat(200) },
            // Also cover previously saved text beyond the current modal limit.
            { name: 'Normal name', description: 'X'.repeat(205) },
            { name: 'K'.repeat(100), description: 'X'.repeat(400) }
          ];
          let baselinePageWidth = 0;
          for (const [index, sample] of samples.entries()) {
            component.keyFeatures = [{ ...sample, icon: null }];
            component.businessBenefits = [{ ...sample }];
            component.useCases = [{ ...sample, icon: null }];
            fixture.detectChanges();
            if (index === 0) baselinePageWidth = document.documentElement.scrollWidth;

            const tables = fixture.nativeElement.querySelectorAll('.details-table') as NodeListOf<HTMLTableElement>;
            expect(tables.length).toBe(3);
            expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(baselinePageWidth);
            for (const table of Array.from(tables)) {
              const bounds = table.getBoundingClientRect();
              const container = table.parentElement!.getBoundingClientRect();
              expect(bounds.right).toBeLessThanOrEqual(container.right + 1);
              expect(bounds.right).toBeLessThanOrEqual(viewport);

              const row = table.tBodies[0].rows[0];
              const actions = row.cells[row.cells.length - 1];
              const button = actions.querySelector('button')!;
              const buttonBounds = button.getBoundingClientRect();
              expect(buttonBounds.left).toBeGreaterThanOrEqual(0);
              expect(buttonBounds.right).toBeLessThanOrEqual(viewport);

              // Check actual text fragments, including breaks inside long words.
              for (const cell of Array.from(row.cells).slice(-3, -1)) {
                const range = document.createRange();
                range.selectNodeContents(cell);
                for (const fragment of Array.from(range.getClientRects())) {
                  expect(fragment.right).toBeLessThanOrEqual(cell.getBoundingClientRect().right + 1);
                }
              }

              button.click();
              fixture.detectChanges();
              const menu = actions.querySelector('div')!;
              expect(menu.querySelectorAll('button').length).toBe(2);
              menu.scrollIntoView({ block: 'center' });
              const menuBounds = menu.getBoundingClientRect();
              expect(menuBounds.left).toBeGreaterThanOrEqual(0);
              expect(menuBounds.right).toBeLessThanOrEqual(viewport);
              const firstAction = menu.querySelector('button')!;
              const actionBounds = firstAction.getBoundingClientRect();
              expect(document.elementFromPoint(actionBounds.left + 8, actionBounds.top + actionBounds.height / 2)?.closest('button')).toBe(firstAction);
              button.click();
              fixture.detectChanges();
            }
          }
        } finally {
          frame.style.width = originalWidth;
        }
      });
    }
  }

  it('getValuePreview should render object values as JSON text', () => {
    expect(component.getValuePreview({ issuer: 'did:example:issuer' })).toBe('{"issuer":"did:example:issuer"}');
  });

  for (const editMode of [false, true]) {
    for (const { type, values } of [
      { type: 'number', values: [{ value: 0, unitOfMeasure: 'GB', isDefault: false }, { value: 10, unitOfMeasure: 'GB', isDefault: true }] },
      { type: 'range', values: [{ valueFrom: 0, valueTo: 10, unitOfMeasure: 'GB', isDefault: true }] },
      { type: 'boolean', values: [{ value: true, isDefault: false }, { value: false, isDefault: true }] }
    ]) {
      it(`should show the saved ${type} in the type dropdown in ${editMode ? 'edit' : 'create'} mode`, async () => {
        component.onTypeChange({ target: { value: type } });
        component.charsForm.patchValue({ name: 'Config option' });
        component.creatingChars = values as any;
        component.saveChar();

        if (editMode) {
          component.generalForm.patchValue({ name: 'Product' });
          component.buildProductToCreate();
          component.prod = { ...component.productSpecToCreate, id: 'prod-1' };
          component.ngOnInit();
        }

        component.editChar(0);
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();

        const select: HTMLSelectElement = fixture.nativeElement.querySelector('[data-cy="prodSpecCharType"]');
        expect(component.charTypeSelected).toBe(type);
        expect(select.value).toBe(type);
        expect(component.creatingChars).toEqual(values as any);
        if (type === 'boolean') {
          expect(component.booleanDefaultTrue).toBeFalse();
        }

        component.saveChar();
        expect(component.prodChars[0].productSpecCharacteristicValue).toEqual(values as any);
      });
    }
  }

  it('should build update patches without create-only scalar defaults', () => {
    component.prod = {
      id: 'prod-1',
      name: 'Original',
      description: 'Original description',
      version: '2.5',
      brand: 'Existing brand',
      productNumber: 'PN-9',
      lifecycleStatus: 'Active',
      relatedParty: [{ id: 'party-1' }]
    };
    component.ngOnInit();
    component.generalForm.patchValue({ name: 'Updated name', description: 'Updated description' });

    const patch = (component as any).buildProductUpdatePatch(false);

    expect(patch.name).toBe('Updated name');
    expect(patch.description).toBe('Updated description');
    expect(patch.version).toBeUndefined();
    expect(patch.brand).toBeUndefined();
    expect(patch.productNumber).toBeUndefined();
    expect(patch.lifecycleStatus).toBeUndefined();
    expect((patch as any).relatedParty).toBeUndefined();
    expect((patch as any).isBundle).toBeUndefined();
  });

  it('should preserve characteristic ids and unknown metadata when edited', () => {
    component.prod = {
      id: 'prod-1',
      name: 'Product',
      description: '',
      productSpecCharacteristic: [{
        id: 'char-1',
        name: 'Speed',
        description: 'Old description',
        configurable: true,
        '@type': 'CustomCharacteristic',
        productSpecCharacteristicValue: [{
          id: 'value-1',
          value: '10',
          isDefault: true,
          unitOfMeasure: 'Gbps',
          '@type': 'CustomValue'
        }]
      }]
    };
    component.ngOnInit();

    component.editChar(0);
    component.charsForm.patchValue({ name: 'Speed', description: 'New description' });
    component.saveChar();

    const patch = (component as any).buildProductUpdatePatch(false);
    const char = patch.productSpecCharacteristic.find((item: any) => item.id === 'char-1');

    expect(char.id).toBe('char-1');
    expect(char.description).toBe('New description');
    expect(char.configurable).toBeTrue();
    expect(char['@type']).toBe('CustomCharacteristic');
    expect(char.productSpecCharacteristicValue[0].id).toBe('value-1');
    expect(char.productSpecCharacteristicValue[0]['@type']).toBe('CustomValue');
  });

  it('should preserve existing attachment metadata in update patches', () => {
    component.prod = {
      id: 'prod-1',
      name: 'Product',
      description: '',
      attachment: [
        {
          id: 'att-image',
          name: 'Profile Picture',
          url: 'https://example.test/image.png',
          attachmentType: 'image/png',
          description: 'Image metadata',
          '@type': 'AttachmentRefOrValue'
        },
        {
          id: 'att-doc',
          name: 'Manual',
          url: 'https://example.test/manual.pdf',
          attachmentType: 'application/pdf',
          description: 'Manual metadata',
          '@type': 'AttachmentRefOrValue'
        },
        {
          id: 'att-backend-only',
          name: 'Backend only',
          description: 'Not represented by upload UI',
          '@type': 'AttachmentRefOrValue'
        }
      ]
    };
    component.ngOnInit();

    const patch = (component as any).buildProductUpdatePatch(false);
    const image = patch.attachment.find((item: any) => item.id === 'att-image');
    const manual = patch.attachment.find((item: any) => item.id === 'att-doc');
    const backendOnly = patch.attachment.find((item: any) => item.id === 'att-backend-only');

    expect(image.description).toBe('Image metadata');
    expect(image['@type']).toBe('AttachmentRefOrValue');
    expect(manual.description).toBe('Manual metadata');
    expect(manual['@type']).toBe('AttachmentRefOrValue');
    expect(backendOnly.description).toBe('Not represented by upload UI');
  });

  it('should require a product image to complete the general info step', () => {
    component.generalForm.patchValue({ name: 'Product' });

    expect(component.isGeneralInfoStepValid()).toBeFalse();
    expect(component.validateCurrentStep()).toBeFalse();

    component.productImageRef = {
      name: 'Profile Picture',
      url: 'https://example.test/image.png',
      attachmentType: 'image/png'
    };

    expect(component.isGeneralInfoStepValid()).toBeTrue();
    expect(component.validateCurrentStep()).toBeTrue();
  });

  it('should require product description and how it works to complete the details step', () => {
    component.generalForm.patchValue({ name: 'Product' });
    component.productImageRef = {
      name: 'Profile Picture',
      url: 'https://example.test/image.png',
      attachmentType: 'image/png'
    };
    component.currentStep = 1;

    expect(component.isProductDetailsStepValid()).toBeFalse();
    expect(component.validateCurrentStep()).toBeFalse();

    component.generalForm.patchValue({ description: 'Product overview' });
    expect(component.isProductDetailsStepValid()).toBeFalse();

    component.howItWorks = 'How it works';
    expect(component.isProductDetailsStepValid()).toBeTrue();
    expect(component.validateCurrentStep()).toBeTrue();
  });

  it('should reject files whose MIME type is not an allowed image format', () => {
    const uploadSpy = spyOn(attachmentService, 'uploadFile');
    const pdfFile = new File(['pdf'], 'document.pdf', { type: 'application/pdf' });
    const input = { files: [pdfFile], value: 'document.pdf' } as unknown as HTMLInputElement;

    component.onProductImageSelected({ target: input } as unknown as Event);

    expect(uploadSpy).not.toHaveBeenCalled();
    expect(component.productImage).toBeNull();
    expect(component.productImageRef).toBeNull();
    expect(component.productImageTouched).toBeTrue();
    expect(component.productImageError).toBe('CREATE_PROD_SPEC._image_invalid');
    expect(input.value).toBe('');
  });

  it('should keep an empty visited dataspace step navigable', () => {
    component.DATA_SPACE_ENABLED = true;
    component.steps = (component as any).getFormSteps();
    const dataspaceIndex = component.steps.indexOf((component as any).stepLabels.dataspace);
    component.productImageRef = {
      name: 'Profile Picture',
      url: 'https://example.test/image.png',
      attachmentType: 'image/png'
    };
    component.generalForm.patchValue({ name: 'Product' });
    component.prodChars = [];
    component.dataspaceChars = [];
    component.currentStep = dataspaceIndex + 1;
    component.highestStep = dataspaceIndex + 1;

    expect(component.completedStep(dataspaceIndex)).toBeTrue();
    expect(component.canNavigate(dataspaceIndex)).toBeTrue();
  });

  it('should treat configuration options as optional', () => {
    component.productImageRef = {
      name: 'Profile Picture',
      url: 'https://example.test/image.png',
      attachmentType: 'image/png'
    };
    component.generalForm.patchValue({
      name: 'Product',
      description: 'Product overview'
    });
    component.howItWorks = 'How it works';
    component.prodChars = [];

    const configIndex = component.steps.indexOf((component as any).stepLabels.config);
    const serviceIndex = component.steps.indexOf((component as any).stepLabels.service);

    expect(component.isOptionalStep(configIndex)).toBeTrue();
    component.isEditMode = true;
    expect(component.canNavigate(serviceIndex)).toBeTrue();
  });

  it('should not let the stepper jump to steps not reached yet when creating', () => {
    spyOn(prodSpecService, 'postProdSpec').and.callThrough();
    component.productImageRef = {
      name: 'Profile Picture',
      url: 'https://example.test/image.png',
      attachmentType: 'image/png'
    };
    component.generalForm.patchValue({ name: 'Product', description: 'Product overview' });
    component.howItWorks = 'How it works';
    component.currentStep = 0;
    component.highestStep = 1;

    const configIndex = component.steps.indexOf((component as any).stepLabels.config);
    expect(component.canNavigate(1)).toBeTrue();
    expect(component.canNavigate(configIndex)).toBeFalse();

    component.handleStepClick(configIndex);
    expect(component.currentStep).toBe(0);
    expect(prodSpecService.postProdSpec).not.toHaveBeenCalled();
  });

  it('should not open the ready modal when creating without a product image', () => {
    component.generalForm.patchValue({ name: 'Product' });

    component.finishProduct();

    expect(component.showSuccessModal).toBeFalse();
    expect(component.productImageTouched).toBeTrue();
    expect(component.currentStep).toBe(0);
  });

  it('should preserve unchanged service and resource reference metadata in update patches', () => {
    component.prod = {
      id: 'prod-1',
      name: 'Product',
      description: '',
      serviceSpecification: [{
        id: 'service-1',
        href: 'service-href',
        name: 'Service',
        '@type': 'ServiceSpecificationRef'
      }, {
        href: 'service-without-id',
        name: 'Backend-only service ref',
        '@type': 'ServiceSpecificationRef'
      }],
      resourceSpecification: [{
        id: 'resource-1',
        href: 'resource-href',
        name: 'Resource',
        '@type': 'ResourceSpecificationRef'
      }, {
        href: 'resource-without-id',
        name: 'Backend-only resource ref',
        '@type': 'ResourceSpecificationRef'
      }]
    };
    component.ngOnInit();

    const patch = (component as any).buildProductUpdatePatch(false);

    expect(patch.serviceSpecification[0]['@type']).toBe('ServiceSpecificationRef');
    expect(patch.serviceSpecification[0].href).toBe('service-href');
    expect(patch.serviceSpecification[1].href).toBe('service-without-id');
    expect(patch.resourceSpecification[0]['@type']).toBe('ResourceSpecificationRef');
    expect(patch.resourceSpecification[0].href).toBe('resource-href');
    expect(patch.resourceSpecification[1].href).toBe('resource-without-id');
  });

  it('should call update with the update patch and no create defaults when saving a step in edit mode', () => {
    const updateSpy = spyOn(prodSpecService, 'updateProdSpec').and.returnValue(of({}));
    component.prod = {
      id: 'prod-1',
      name: 'Product',
      description: 'Overview',
      version: '2.5',
      brand: 'Existing brand',
      productNumber: 'PN-9',
      attachment: [{ name: 'Profile Picture', url: 'https://example.test/image.png', attachmentType: 'image/png' }]
    };
    component.ngOnInit();
    component.howItWorks = 'How it works';
    component.generalForm.patchValue({ name: 'Updated product' });

    component.saveAndContinue();

    const body = updateSpy.calls.mostRecent().args[0] as any;
    expect(updateSpy).toHaveBeenCalledWith(jasmine.any(Object), 'prod-1');
    expect(body.name).toBe('Updated product');
    expect(body.lifecycleStatus).toBeUndefined();
    expect(body.version).toBeUndefined();
    expect(body.brand).toBeUndefined();
    expect(body.productNumber).toBeUndefined();
    expect(component.currentStep).toBe(1);
  });

  it('should leave directly when leaving product spec creation without draft data', () => {
    const backSpy = spyOn(eventMessage, 'emitSellerProductSpec');

    component.onBackClick();

    expect(component.showLeaveModal).toBeFalse();
    expect(backSpy).toHaveBeenCalledWith(true);
  });

  it('should show the leave modal when leaving product spec creation with draft data', () => {
    const backSpy = spyOn(eventMessage, 'emitSellerProductSpec');
    component.generalForm.patchValue({ name: 'Draft product' });

    component.onBackClick();

    expect(component.showLeaveModal).toBeTrue();
    expect(backSpy).not.toHaveBeenCalled();
  });

  it('should keep the leave modal open when saving draft without mandatory data', () => {
    const saveSpy = spyOn(prodSpecService, 'postProdSpec');
    component.showLeaveModal = true;
    component.generalForm.patchValue({ name: 'Draft product' });

    component.confirmLeave();

    expect(saveSpy).not.toHaveBeenCalled();
    expect(component.showLeaveModal).toBeTrue();
    expect(component.productImageTouched).toBeTrue();
  });

  it('should keep the leave modal open when product details mandatory data is missing', () => {
    const saveSpy = spyOn(prodSpecService, 'postProdSpec');
    component.showLeaveModal = true;
    component.generalForm.patchValue({ name: 'Draft product' });
    component.productImageRef = {
      name: 'Profile Picture',
      url: 'https://example.test/image.png',
      attachmentType: 'image/png'
    };

    component.confirmLeave();

    expect(saveSpy).not.toHaveBeenCalled();
    expect(component.showLeaveModal).toBeTrue();
  });

  it('should discard product spec draft changes without saving them', () => {
    const saveSpy = spyOn(prodSpecService, 'postProdSpec');
    const backSpy = spyOn(eventMessage, 'emitSellerProductSpec');
    component.showLeaveModal = true;

    component.discardLeave();

    expect(saveSpy).not.toHaveBeenCalled();
    expect(component.showLeaveModal).toBeFalse();
    expect(backSpy).toHaveBeenCalledWith(true);
  });

  it('should save a valid product spec draft when confirming leave', () => {
    const saveSpy = spyOn(prodSpecService, 'postProdSpec').and.returnValue(of({ id: 'prod-1' }) as any);
    component.showLeaveModal = true;
    component.generalForm.patchValue({ name: 'Draft product', description: 'Product overview' });
    component.howItWorks = 'How it works';
    component.productImageRef = {
      name: 'Profile Picture',
      url: 'https://example.test/image.png',
      attachmentType: 'image/png'
    };

    component.confirmLeave();

    expect(saveSpy).toHaveBeenCalledWith(jasmine.objectContaining({
      name: 'Draft product',
      lifecycleStatus: 'Active'
    }) as any);
    expect(component.showLeaveModal).toBeFalse();
  });

  it('should open product spec leave modal when the header leave event is emitted', () => {
    component.generalForm.patchValue({ name: 'Draft product' });

    eventMessage.emitLeaveProductSpecEditorRequest();

    expect(component.showLeaveModal).toBeTrue();
  });

  describe('step by step saving', () => {
    const IMAGE = { name: 'Profile Picture', url: 'https://example.test/image.png', attachmentType: 'image/png' };

    function stepIndex(key: string): number {
      return component.steps.indexOf((component as any).stepLabels[key]);
    }

    function fillMandatoryInfo() {
      component.generalForm.patchValue({ name: 'Product', description: 'Overview' });
      component.productImageRef = { ...IMAGE };
      component.howItWorks = 'How it works';
    }

    function savedSpec(body: any, extra: any = {}) {
      return {
        ...body,
        id: 'prod-1',
        href: 'urn:prod-1',
        lastUpdate: '2026-12-10T10:00:00Z',
        relatedParty: [{ id: 'party-1', role: 'Seller', name: 'Filled by the backend' }],
        ...extra
      };
    }

    function respondToPost() {
      return spyOn(prodSpecService, 'postProdSpec').and.callFake((body: any) => of(savedSpec(body)) as any);
    }

    function persistAfterMandatorySteps() {
      fillMandatoryInfo();
      component.currentStep = stepIndex('details');
      component.saveAndContinue();
    }

    describe('compliance level', () => {
      function credential(level: string) {
        const encode = (value: any) => btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
        const token = `${encode({ alg: 'none', typ: 'JWT' })}.${encode({ vc: { credentialSubject: { 'gx:labelLevel': level } } })}.`;
        return { id: 'vc-1', name: 'Compliance:VC', productSpecCharacteristicValue: [{ isDefault: true, value: token }] };
      }

      function openSpec(chars: any[]) {
        component.prod = {
          id: 'prod-1',
          name: 'Product',
          description: 'Overview',
          lifecycleStatus: 'Active',
          attachment: [{ ...IMAGE }],
          productSpecCharacteristic: chars
        };
        component.ngOnInit();
        component.currentStep = stepIndex('compliance');
        fixture.detectChanges();
      }

      function levelCard(): HTMLElement | null {
        return fixture.nativeElement.querySelector('[data-cy="complianceLevel"]');
      }

      [
        ['BL', 'PRODUCT_DETAILS._compliance_baseline', 'PRODUCT_DETAILS._compliance_baseline_desc'],
        ['P', 'PRODUCT_DETAILS._compliance_professional', 'PRODUCT_DETAILS._compliance_professional_desc'],
        ['PP', 'PRODUCT_DETAILS._compliance_professional_plus', 'PRODUCT_DETAILS._compliance_professional_plus_desc']
      ].forEach(([level, name, description]) => {
        it(`should show the ${level} level reached on the compliance step`, () => {
          openSpec([credential(level)]);
          expect(levelCard()!.textContent).toContain(name);
          expect(levelCard()!.textContent).toContain(description);
        });
      });

      it('should not show a level when the spec has no compliance credential', () => {
        openSpec([]);
        expect(component.complianceLevel).toBeNull();
        expect(levelCard()).toBeNull();
      });

      it('should not show a level when the credential cannot be read', () => {
        openSpec([{ id: 'vc-1', name: 'Compliance:VC', productSpecCharacteristicValue: [{ value: 'not-a-jwt' }] }]);
        expect(levelCard()).toBeNull();
      });

      it('should send the credential back untouched and keep the level after saving', () => {
        const vc = credential('P');
        openSpec([vc]);
        component.howItWorks = 'How it works';
        component.generalForm.patchValue({ name: 'Renamed' });
        const update = spyOn(prodSpecService, 'updateProdSpec').and.callFake((body: any) => of(savedSpec(body)) as any);

        component.finishProduct();

        const sent = update.calls.mostRecent().args[0].productSpecCharacteristic;
        expect(sent.filter((char: any) => char.name === 'Compliance:VC')).toEqual([vc]);
        expect(component.complianceLevel?.level).toBe('P');
      });
    });

    describe('compliance step status', () => {
      const VC_CHAR = { id: 'vc-1', name: 'Compliance:VC', productSpecCharacteristicValue: [{ isDefault: true, value: 'not-a-jwt' }] };

      function openSpec(chars: any[], status: any) {
        spyOn(prodSpecService, 'getComplianceValidationStatus').and.returnValue(status);
        component.prod = {
          id: 'prod-1',
          name: 'Product',
          description: 'Overview',
          lifecycleStatus: 'Active',
          attachment: [{ ...IMAGE }],
          productSpecCharacteristic: chars
        };
        component.ngOnInit();
        component.howItWorks = 'How it works';
        component.currentStep = 0;
        fixture.detectChanges();
      }

      function requiredNotice(): HTMLElement | null {
        return fixture.nativeElement.querySelector('[data-cy="complianceValidationRequired"]');
      }

      it('should show the warning while validation has never been requested', () => {
        openSpec([], of({ specId: 'prod-1', inProgress: false }));
        const compliance = stepIndex('compliance');

        expect(component.completedStep(compliance)).toBeFalse();
        expect(component.stepHasWarning(compliance)).toBeTrue();
        expect(component.stepShowCheck(compliance)).toBeFalse();
      });

      it('should show the check once validation is in progress', () => {
        openSpec([], of({ specId: 'prod-1', inProgress: true, requestedAt: '2026-12-01T10:00:00Z' }));
        const compliance = stepIndex('compliance');

        expect(component.stepHasWarning(compliance)).toBeFalse();
        expect(component.stepShowCheck(compliance)).toBeTrue();
      });

      it('should show the check once validation has finished', () => {
        openSpec([VC_CHAR], of({ specId: 'prod-1', inProgress: false }));
        const compliance = stepIndex('compliance');

        expect(component.stepHasWarning(compliance)).toBeFalse();
        expect(component.stepShowCheck(compliance)).toBeTrue();
      });

      it('should not warn while the validation status is being checked', () => {
        openSpec([], new Subject<any>());

        expect(component.checkingValidationStatus).toBeTrue();
        expect(component.stepHasWarning(stepIndex('compliance'))).toBeFalse();
      });

      it('should not warn about a new spec before the compliance step is reached', () => {
        expect(component.isEditMode).toBeFalse();
        expect(component.stepHasWarning(stepIndex('compliance'))).toBeFalse();
      });

      it('should still save, navigate and finish without a validation request', () => {
        openSpec([], of({ specId: 'prod-1', inProgress: false }));
        const compliance = stepIndex('compliance');
        component.currentStep = compliance;
        fixture.detectChanges();
        const update = spyOn(prodSpecService, 'updateProdSpec').and.callFake((body: any) => of(savedSpec(body)) as any);

        expect(component.validateCurrentStep()).toBeTrue();
        expect(component.canNavigate(0)).toBeTrue();
        const finish: HTMLButtonElement = fixture.nativeElement.querySelector('[data-cy="prodSpecFinish"]');
        expect(finish.disabled).toBeFalse();
        finish.click();

        expect(update).toHaveBeenCalled();
      });

      it('should explain that validation is required until it is requested', () => {
        openSpec([], of({ specId: 'prod-1', inProgress: false }));
        component.currentStep = stepIndex('compliance');
        fixture.detectChanges();
        expect(requiredNotice()!.textContent).toContain('CREATE_PROD_SPEC._validation_required_desc');

        component.onValidationRequested('2026-12-01T10:00:00Z');
        fixture.detectChanges();
        expect(requiredNotice()).toBeNull();
      });
    });

    describe('validation already in progress', () => {
      const SELF_ATT_CHAR = { id: 'sa-1', name: 'Compliance:SelfAtt', productSpecCharacteristicValue: [{ isDefault: true, value: 'https://files.test/self.pdf' }] };

      function openSpec() {
        component.prod = {
          id: 'prod-1',
          name: 'Product',
          description: 'Overview',
          lifecycleStatus: 'Active',
          attachment: [{ ...IMAGE }],
          productSpecCharacteristic: [SELF_ATT_CHAR]
        };
        component.ngOnInit();
        component.currentStep = stepIndex('compliance');
        fixture.detectChanges();
      }

      function requestButton(): HTMLButtonElement {
        return fixture.nativeElement.querySelector('[data-cy="requestComplianceValidation"]');
      }

      function notice(): HTMLElement | null {
        return fixture.nativeElement.querySelector('[data-cy="complianceValidationInProgress"]');
      }

      it('should disable the request and explain why when a validation is in progress', () => {
        const status = spyOn(prodSpecService, 'getComplianceValidationStatus')
          .and.returnValue(of({ specId: 'prod-1', inProgress: true, requestedAt: '2026-12-01T10:00:00Z' }));

        openSpec();

        expect(status).toHaveBeenCalledWith('prod-1');
        expect(requestButton().disabled).toBeTrue();
        expect(requestButton().title).toBe('CREATE_PROD_SPEC._validation_in_progress_title');
        expect(notice()!.textContent).toContain('CREATE_PROD_SPEC._validation_in_progress_title');
        expect(notice()!.textContent).toContain('CREATE_PROD_SPEC._validation_in_progress_desc_date');
      });

      it('should allow the request when no validation is in progress', () => {
        spyOn(prodSpecService, 'getComplianceValidationStatus').and.returnValue(of({ specId: 'prod-1', inProgress: false }));

        openSpec();

        expect(notice()).toBeNull();
        expect(requestButton().disabled).toBeFalse();
      });

      it('should keep the request available when the status cannot be checked', () => {
        spyOn(console, 'error');
        spyOn(prodSpecService, 'getComplianceValidationStatus').and.returnValue(throwError(() => ({ status: 500 })));

        openSpec();

        expect(notice()).toBeNull();
        expect(requestButton().disabled).toBeFalse();
      });

      it('should not check the status of a spec being created', () => {
        const status = spyOn(prodSpecService, 'getComplianceValidationStatus');
        respondToPost();

        persistAfterMandatorySteps();

        expect(status).not.toHaveBeenCalled();
      });

      it('should keep the request disabled after requesting it while creating the spec', () => {
        const status = spyOn(prodSpecService, 'getComplianceValidationStatus');
        respondToPost();
        spyOn(prodSpecService, 'updateProdSpec').and.callFake((body: any) => of(savedSpec(body)) as any);
        persistAfterMandatorySteps();
        component.currentStep = stepIndex('compliance');
        component.highestStep = component.currentStep;
        component.selfAttestationFile = { name: 'self.pdf', url: 'https://files.test/self.pdf' };
        fixture.detectChanges();
        expect(requestButton().disabled).toBeFalse();

        component.requestValidation();
        component.onValidationRequested('2026-12-10T10:00:00Z');
        component.closeRequestValidationModal();
        fixture.detectChanges();

        expect(component.isEditMode).toBeFalse();
        expect(requestButton().disabled).toBeTrue();
        expect(notice()).not.toBeNull();

        // Later saves do not enable it again
        component.howItWorks = 'Changed';
        component.finishProduct();
        component.showSuccessModal = false;
        fixture.detectChanges();
        expect(requestButton().disabled).toBeTrue();
        expect(status).not.toHaveBeenCalled();
      });

      it('should disable the request once it has been sent from the drawer', () => {
        spyOn(prodSpecService, 'getComplianceValidationStatus').and.returnValue(of({ specId: 'prod-1', inProgress: false }));
        openSpec();

        component.onValidationRequested('2026-12-10T10:00:00Z');
        fixture.detectChanges();

        expect(requestButton().disabled).toBeTrue();
        expect(notice()).not.toBeNull();
      });
    });

    describe('compliance validation request', () => {
      const SELF_ATT = { name: 'self.pdf', url: 'https://files.test/self.pdf' };

      function goToCompliance() {
        component.currentStep = stepIndex('compliance');
        component.highestStep = component.currentStep;
      }

      it('should show the request button next to the final save button only on the compliance step', () => {
        fillMandatoryInfo();
        component.currentStep = stepIndex('faqs');
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('[data-cy="requestComplianceValidation"]')).toBeNull();

        goToCompliance();
        fixture.detectChanges();
        const finish: HTMLElement = fixture.nativeElement.querySelector('[data-cy="prodSpecFinish"]');
        const request: HTMLButtonElement = fixture.nativeElement.querySelector('[data-cy="requestComplianceValidation"]');
        expect(finish.nextElementSibling).toBe(request);
        expect(request.disabled).toBeTrue();

        component.selfAttestationFile = { ...SELF_ATT };
        fixture.detectChanges();
        expect(request.disabled).toBeFalse();
      });

      it('should save pending changes in create mode and open the modal with the saved spec', () => {
        const post = respondToPost();
        persistAfterMandatorySteps();
        const update = spyOn(prodSpecService, 'updateProdSpec').and.callFake((body: any) => of(savedSpec(body)) as any);
        goToCompliance();
        component.selfAttestationFile = { ...SELF_ATT };

        component.requestValidation();

        expect(post).toHaveBeenCalledTimes(1);
        expect(update).toHaveBeenCalledTimes(1);
        expect(component.prod.id).toBe('prod-1');
        expect(component.prod.productSpecCharacteristic.some((c: any) => c.name === 'Compliance:SelfAtt')).toBeTrue();
        expect(component.showRequestValidationModal).toBeTrue();
      });

      it('should open the modal without a request when everything is saved', () => {
        respondToPost();
        persistAfterMandatorySteps();
        const update = spyOn(prodSpecService, 'updateProdSpec').and.callFake((body: any) => of(savedSpec(body)) as any);
        goToCompliance();
        component.selfAttestationFile = { ...SELF_ATT };
        component.finishProduct();
        update.calls.reset();
        component.showSuccessModal = false;

        component.requestValidation();

        expect(update).not.toHaveBeenCalled();
        expect(component.showRequestValidationModal).toBeTrue();
      });

      it('should not open the modal when saving fails', () => {
        respondToPost();
        persistAfterMandatorySteps();
        spyOn(prodSpecService, 'updateProdSpec').and.returnValue(throwError(() => ({ error: { error: 'Boom' } })));
        goToCompliance();
        component.selfAttestationFile = { ...SELF_ATT };

        component.requestValidation();

        expect(component.showRequestValidationModal).toBeFalse();
      });
    });

    it('should not store anything when continuing from the general info step', () => {
      const post = spyOn(prodSpecService, 'postProdSpec');
      fillMandatoryInfo();

      component.saveAndContinue();

      expect(post).not.toHaveBeenCalled();
      expect(component.currentStep).toBe(1);
      expect(component.isPersisted).toBeFalse();
      expect(component.stepRequiresSave()).toBeTrue();
    });

    it('should create the spec as Active when the mandatory steps are saved', () => {
      const post = respondToPost();
      const stats = spyOn(eventMessage, 'emitProviderStatsTransition');
      const back = spyOn(eventMessage, 'emitSellerProductSpec');

      persistAfterMandatorySteps();

      expect(post).toHaveBeenCalledOnceWith(jasmine.objectContaining({ name: 'Product', lifecycleStatus: 'Active' }) as any);
      expect(component.isPersisted).toBeTrue();
      expect(component.prod.relatedParty[0].name).toBe('Filled by the backend');
      expect(component.currentStep).toBe(stepIndex('details') + 1);
      expect(stats).toHaveBeenCalledWith({ entity: 'productSpecification', previousLifecycleStatus: null, nextLifecycleStatus: 'Active' });
      expect(back).not.toHaveBeenCalled();
    });

    it('should patch the saved spec on later steps without backend managed fields', () => {
      respondToPost();
      const update = spyOn(prodSpecService, 'updateProdSpec').and.callFake((body: any) => of(savedSpec(body)) as any);
      persistAfterMandatorySteps();
      component.faqs = [{ question: 'Q', answer: 'A', expanded: false }];

      component.saveAndContinue();

      expect(update).toHaveBeenCalledTimes(1);
      const [body, id] = update.calls.mostRecent().args as any[];
      expect(id).toBe('prod-1');
      expect(body.description).toContain('data-q="Q"');
      for (const key of ['id', 'href', 'lastUpdate', 'relatedParty', 'lifecycleStatus', 'version', 'brand']) {
        expect(body[key]).withContext(key).toBeUndefined();
      }
    });

    it('should skip the request when nothing changed since the last save', () => {
      respondToPost();
      const update = spyOn(prodSpecService, 'updateProdSpec').and.callFake((body: any) => of(savedSpec(body)) as any);
      persistAfterMandatorySteps();
      const step = component.currentStep;

      component.saveAndContinue();

      expect(update).not.toHaveBeenCalled();
      expect(component.currentStep).toBe(step + 1);
    });

    it('should stay on the step when the save fails', () => {
      spyOn(prodSpecService, 'postProdSpec').and.returnValue(throwError(() => ({ error: { error: 'Boom' } })) as any);
      fillMandatoryInfo();
      component.currentStep = stepIndex('details');

      component.saveAndContinue();

      expect(component.currentStep).toBe(stepIndex('details'));
      expect(component.isPersisted).toBeFalse();
      expect(component.showError).toBeTrue();
      expect(component.loading).toBeFalse();
    });

    it('should keep characteristic ids stable across saves', () => {
      respondToPost();
      const update = spyOn(prodSpecService, 'updateProdSpec').and.callFake((body: any) => of(savedSpec(body)) as any);
      component.selfAttestationFile = { name: 'self.pdf', url: 'https://files.test/self.pdf' };
      persistAfterMandatorySteps();
      const postedChar = (prodSpecService.postProdSpec as jasmine.Spy).calls.mostRecent().args[0]
        .productSpecCharacteristic.find((char: any) => char.name === 'Compliance:SelfAtt');
      component.faqs = [{ question: 'Q', answer: 'A', expanded: false }];

      component.saveAndContinue();

      const patchedChar = update.calls.mostRecent().args[0].productSpecCharacteristic
        .find((char: any) => char.name === 'Compliance:SelfAtt');
      expect(postedChar.id).toMatch(/^urn:ngsi-ld:characteristic:/);
      expect(patchedChar.id).toBe(postedChar.id);
    });

    it('should save the last step and ask whether to validate', () => {
      respondToPost();
      persistAfterMandatorySteps();
      component.currentStep = component.steps.length - 1;

      component.finishProduct();

      expect(component.showSuccessModal).toBeTrue();
      expect(component.canValidateProduct()).toBeTrue();
    });

    it('should only send the lifecycle status when validating from the modal', () => {
      respondToPost();
      const update = spyOn(prodSpecService, 'updateProdSpec').and.returnValue(of({}) as any);
      const stats = spyOn(eventMessage, 'emitProviderStatsTransition');
      const back = spyOn(eventMessage, 'emitSellerProductSpec');
      persistAfterMandatorySteps();
      component.currentStep = component.steps.length - 1;
      component.finishProduct();

      component.validateProduct();

      expect(update).toHaveBeenCalledOnceWith({ lifecycleStatus: 'Launched' }, 'prod-1');
      expect(stats).toHaveBeenCalledWith({ entity: 'productSpecification', previousLifecycleStatus: 'Active', nextLifecycleStatus: 'Launched' });
      expect(back).toHaveBeenCalledWith(true);
    });

    it('should go back to the list without requests when choosing later', () => {
      respondToPost();
      const update = spyOn(prodSpecService, 'updateProdSpec');
      const toast = spyOn(eventMessage, 'emitSpecCreated');
      const back = spyOn(eventMessage, 'emitSellerProductSpec');
      persistAfterMandatorySteps();
      component.currentStep = component.steps.length - 1;
      component.finishProduct();

      component.closeReadyModal();

      expect(update).not.toHaveBeenCalled();
      expect(component.showSuccessModal).toBeFalse();
      expect(toast).toHaveBeenCalledWith('CREATE_PROD_SPEC._draft_saved');
      expect(back).toHaveBeenCalledWith(true);
    });

    it('should not offer validation when finishing the edit of a validated spec', () => {
      spyOn(prodSpecService, 'updateProdSpec').and.callFake((body: any) => of(savedSpec(body, { lifecycleStatus: 'Launched' })) as any);
      const back = spyOn(eventMessage, 'emitSellerProductSpec');
      component.prod = { id: 'prod-1', name: 'Product', description: 'Overview', lifecycleStatus: 'Launched', attachment: [IMAGE] };
      component.ngOnInit();
      component.howItWorks = 'How it works';
      component.currentStep = component.steps.length - 1;

      component.finishProduct();

      expect(component.showSuccessModal).toBeFalse();
      expect(back).toHaveBeenCalledWith(true);
    });

    it('should leave an opened spec directly when nothing changed and warn otherwise', () => {
      const back = spyOn(eventMessage, 'emitSellerProductSpec');
      component.prod = { id: 'prod-1', name: 'Product', description: 'Overview', attachment: [IMAGE] };
      component.ngOnInit();

      component.onBackClick();
      expect(back).toHaveBeenCalledWith(true);
      expect(component.showLeaveModal).toBeFalse();

      back.calls.reset();
      component.generalForm.patchValue({ name: 'Renamed' });
      component.onBackClick();
      expect(back).not.toHaveBeenCalled();
      expect(component.showLeaveModal).toBeTrue();
    });

    it('should save pending changes when leaving a saved spec', () => {
      respondToPost();
      const update = spyOn(prodSpecService, 'updateProdSpec').and.callFake((body: any) => of(savedSpec(body)) as any);
      const back = spyOn(eventMessage, 'emitSellerProductSpec');
      persistAfterMandatorySteps();
      component.faqs = [{ question: 'Q', answer: 'A', expanded: false }];
      component.onBackClick();
      expect(component.showLeaveModal).toBeTrue();

      component.confirmLeave();

      expect(update).toHaveBeenCalledTimes(1);
      expect(back).toHaveBeenCalledWith(true);
    });

    it('should only navigate with the stepper in edit mode', () => {
      const update = spyOn(prodSpecService, 'updateProdSpec');
      component.prod = { id: 'prod-1', name: 'Product', description: 'Overview', attachment: [IMAGE] };
      component.ngOnInit();
      component.howItWorks = 'How it works';
      component.generalForm.patchValue({ name: 'Renamed' });

      component.handleStepClick(stepIndex('faqs'));

      expect(update).not.toHaveBeenCalled();
      expect(component.currentStep).toBe(stepIndex('faqs'));
    });

    it('should move forward to an already reached step without saving in create mode', () => {
      const post = respondToPost();
      fillMandatoryInfo();
      component.currentStep = stepIndex('details');
      component.highestStep = stepIndex('faqs');

      component.handleStepClick(stepIndex('faqs'));

      expect(post).not.toHaveBeenCalled();
      expect(component.currentStep).toBe(stepIndex('faqs'));
    });

    it('should ignore stepper clicks on steps not reached yet in create mode', () => {
      const post = respondToPost();
      fillMandatoryInfo();
      component.currentStep = stepIndex('details');
      component.highestStep = stepIndex('details');

      component.handleStepClick(stepIndex('faqs'));

      expect(post).not.toHaveBeenCalled();
      expect(component.currentStep).toBe(stepIndex('details'));
    });

    describe('with DSP enabled', () => {
      let originalDsp: boolean;

      beforeEach(() => {
        originalDsp = (environment as any).DSP_ENABLED;
        (environment as any).DSP_ENABLED = true;
        component.DATA_SPACE_ENABLED = true;
        component.steps = (component as any).getFormSteps();
      });

      afterEach(() => {
        (environment as any).DSP_ENABLED = originalDsp;
      });

      it('should create the external id once, when the spec is marked as DSP compatible', () => {
        respondToPost();
        const update = spyOn(prodSpecService, 'updateProdSpec').and.callFake((body: any) => of(savedSpec(body)) as any);
        component.generalForm.patchValue({ dspCompatible: true });
        const externalId = component.dspExternalId;
        expect(externalId).toBeTruthy();

        persistAfterMandatorySteps();
        component.faqs = [{ question: 'Q', answer: 'A', expanded: false }];
        component.saveAndContinue();

        const posted = (prodSpecService.postProdSpec as jasmine.Spy).calls.mostRecent().args[0];
        expect(posted.externalId).toBe(externalId);
        expect(update.calls.mostRecent().args[0].externalId).toBe(externalId);
      });

      it('should save before the dataspace configuration is filled in, without config characteristics', () => {
        const post = respondToPost();
        component.generalForm.patchValue({ dspCompatible: true });

        persistAfterMandatorySteps();

        const chars = post.calls.mostRecent().args[0].productSpecCharacteristic;
        expect(chars.some((char: any) => char.valueType === 'upstreamAddress')).toBeFalse();
        expect(component.canValidateProduct()).toBeFalse();
      });

      it('should block saving while the dataspace configuration is partially filled', () => {
        const post = respondToPost();
        component.generalForm.patchValue({ dspCompatible: true });
        component.dspConfigForm.patchValue({ upstreamAddress: 'https://upstream.test' });
        fillMandatoryInfo();
        component.currentStep = stepIndex('details');

        component.saveAndContinue();

        expect(post).not.toHaveBeenCalled();
        expect(component.currentStep).toBe(stepIndex('dataspace'));
      });
    });
  });
});
