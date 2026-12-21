import { Component, OnInit, ChangeDetectorRef, HostListener, ElementRef, ViewChild, OnDestroy, DoCheck, Input } from '@angular/core';
import { Router } from '@angular/router';
import {LocalStorageService} from "src/app/services/local-storage.service";
import {EventMessageService} from "src/app/services/event-message.service";
import { ProductSpecServiceService } from 'src/app/services/product-spec-service.service';
import { ResourceSpecServiceService } from 'src/app/services/resource-spec-service.service';
import { ServiceSpecServiceService } from 'src/app/services/service-spec-service.service';
import { AttachmentServiceService } from 'src/app/services/attachment-service.service';
import { LoginInfo } from 'src/app/models/interfaces';
import { FormGroup, FormControl, Validators } from '@angular/forms';
import moment from 'moment';
import { v4 as uuidv4 } from 'uuid';
import { jsonValidator, noWhitespaceValidator } from 'src/app/validators/validators';
import { finalize, map, Observable, Subject, Subscription, switchMap } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { POPULAR_ICON_CATEGORIES, findIconByName, IconCategory } from 'src/app/config/popular-icons';
import { TranslateService } from '@ngx-translate/core';
import {components} from "src/app/models/product-catalog";
import { environment } from 'src/environments/environment';
import { PRODUCT_DETAILS_END, PRODUCT_DETAILS_START, parseProductSpecDescription } from 'src/app/shared/product-spec/product-spec-description';
import { isProductSpecValidatable } from 'src/app/shared/product-spec/product-spec-completeness';
import { ComplianceLevelInfo, complianceLevelInfo, extractComplianceLevelFromVcToken } from 'src/app/shared/compliance-credential.utils';
type ProductSpecification_Create = components["schemas"]["ProductSpecification_Create"];
type ProductSpecification_Update = components["schemas"]["ProductSpecification_Update"];
type CharacteristicValueSpecification = components["schemas"]["CharacteristicValueSpecification"];
type ProductSpecificationCharacteristic = components["schemas"]["ProductSpecificationCharacteristic"];

type ProductSpecStepKey = 'general' | 'details' | 'config' | 'dataspace' | 'service' | 'resource' | 'faqs' | 'compliance';

type ComplianceFileEntry = {
  name: string;
  size?: number;
  url?: string;
  _uploading?: boolean;
  id?: string;
  charName?: string;
  originalChar?: any;
};

const COMPLIANCE_DOCUMENT_TYPES = new Map([
  ['pdf', 'application/pdf'],
  ['doc', 'application/msword'],
  ['docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
]);

const DSP_CHARS: string[] = [
  'endpointUrl',
  'upstreamAddress',
  'targetSpecification',
  'serviceConfiguration',
  'credentialsConfig',
  'authorizationPolicy',
  'transferPath',
  'transferType'
];

const ALLOWED_PRODUCT_IMAGE_TYPES = new Set([
  'image/svg+xml',
  'image/png',
  'image/jpeg',
  'image/gif'
]);

class InvalidProductImageError extends Error {}

@Component({
  selector: 'create-product-spec',
  templateUrl: './create-product-spec.component.html',
  styleUrl: './create-product-spec.component.css'
})
export class CreateProductSpecComponent implements OnInit, OnDestroy, DoCheck {

  @Input() prod: any = null;
  isEditMode: boolean = false;
  partyId:any='';

  productSpecToCreate:ProductSpecification_Create | undefined;
  productSpecToUpdate:ProductSpecification_Update | undefined;

  stepsElements:string[]=['general-info','chars'];
  stepsCircles:string[]=['general-circle','chars-circle'];
  currentStep = 0;
  highestStep = 0;
  steps: string[] = [];
  private readonly stepLabels: Record<ProductSpecStepKey, string> = {
    general: 'CREATE_PROD_SPEC._step_general_info',
    details: 'CREATE_PROD_SPEC._step_product_details',
    config: 'CREATE_PROD_SPEC._step_configuration_options',
    dataspace: 'CREATE_PROD_SPEC._step_dataspace_configuration',
    service: 'CREATE_PROD_SPEC._step_service_specs',
    resource: 'CREATE_PROD_SPEC._step_resource_specs',
    faqs: 'CREATE_PROD_SPEC._step_faqs',
    compliance: 'CREATE_PROD_SPEC._step_compliance_profile'
  };

  productImage: { name: string, size?: number } | null = null;
  productImageUrl: string | null = null;
  productImageRef: any | null = null;
  uploadingImage: boolean = false;
  productImageTouched: boolean = false;
  productImageError: string | null = null;
  private productImageUpload: Subscription | null = null;
  attachments: any[] = [];
  uploadingAttachment: boolean = false;
  attachmentFileErrors: { name: string; message: string }[] = [];

  howItWorks: string = '';
  keyFeatures: { name: string, description: string, icon: string | null }[] = [];
  businessBenefits: { name: string, description: string }[] = [];
  useCases: { name: string, description: string, icon: string | null }[] = [];

  iconCategories: IconCategory[] = POPULAR_ICON_CATEGORIES;
  resolveIcon = findIconByName;

  itemModal: {
    type: 'feature' | 'benefit' | 'usecase' | null,
    name: string,
    description: string,
    icon: string | null,
    editIdx: number | null
  } = { type: null, name: '', description: '', icon: null, editIdx: null };

  openItemMenuIdx: { type: string, idx: number } | null = null;

  availableServiceSpecs: any[] = [];
  availableResourceSpecs: any[] = [];
  private specListRequest = { service: 0, resource: 0 };
  linkedServiceSpecIds: string[] = [];
  linkedResourceSpecIds: string[] = [];
  serviceDropdownOpen: boolean = false;
  resourceDropdownOpen: boolean = false;
  serviceSearch: string = '';
  resourceSearch: string = '';

  faqs: { question: string, answer: string, expanded: boolean }[] = [];
  draggingFaqIdx: number | null = null;
  faqDeleteIdx: number | null = null;

  usageSpecs: { name: string, description: string, metrics: { name: string, description: string }[] }[] = [];
  usageMenuIdx: number | null = null;
  usageMetricMenuIdx: number | null = null;
  usageModal: {
    isOpen: boolean,
    editIdx: number | null,
    name: string,
    description: string,
    metrics: { name: string, description: string }[],
    metricFormOpen: boolean,
    metricName: string,
    metricDescription: string,
    metricEditIdx: number | null
  } = { isOpen: false, editIdx: null, name: '', description: '', metrics: [], metricFormOpen: false, metricName: '', metricDescription: '', metricEditIdx: null };

  showPreview:boolean=false;
  showEmoji:boolean=false;
  description:string='';

  showGeneral:boolean=true;
  showChars:boolean=false;
  showSummary:boolean=false;
  generalDone:boolean=false;
  charsDone:boolean=false;
  finishDone:boolean=false;

  generalForm = new FormGroup({
    name: new FormControl('', [Validators.required, Validators.maxLength(100), noWhitespaceValidator]),
    description: new FormControl('', Validators.maxLength(100000)),
    dspCompatible: new FormControl(false),
  });

  DATA_SPACE_ENABLED: boolean = environment.DATA_SPACE_ENABLED;
  newEndpointUrl: string = '';
  newEndpointDescription: string = '';
  newEndpointName: string = '';
  endpointUrls: { url: string; description: string; name: string; id?: string }[] = [];
  readonly transferTypes: string[] = ['HttpData-PULL', 'HttpData-PUSH'];
  dspConfigForm = new FormGroup({
    upstreamAddress: new FormControl('', [Validators.required]),
    transferPath: new FormControl(''),
    transferType: new FormControl('HttpData-PULL', [Validators.required]),
    targetSpecification: new FormControl('', [Validators.required, jsonValidator]),
    serviceConfiguration: new FormControl('', [Validators.required, jsonValidator]),
    credentialsConfig: new FormControl('', [Validators.required, jsonValidator]),
    policyConfig: new FormControl('', [Validators.required, jsonValidator]),
  });

  charsForm = new FormGroup({
    name: new FormControl('', [Validators.required, Validators.maxLength(100), noWhitespaceValidator]),
    description: new FormControl('')
  });
  charIsOptional: boolean = false;
  stringCharSelected:boolean=true;
  numberCharSelected:boolean=false;
  rangeCharSelected:boolean=false;
  booleanCharSelected:boolean=false;
  booleanDefaultTrue:boolean=true;
  prodChars:ProductSpecificationCharacteristic[]=[];
  dataspaceChars:ProductSpecificationCharacteristic[]=[];
  creatingChars:CharacteristicValueSpecification[]=[];
  showCreateChar:boolean=false;

  errorMessage:any='';
  showError:boolean=false;
  loading:boolean=false;
  editingCharIdx: number | null = null;
  openCharMenuIdx: number | null = null;
  showLeaveModal: boolean = false;
  showSuccessModal: boolean = false;
  createdProdId: string | null = null;
  // Created when the seller marks the spec as DSP compatible, so every save
  // sends the same value.
  dspExternalId: string | null = null;
  // Serialized body of the last successful save, used to detect unsaved
  // changes and to skip PATCH requests that would not change anything.
  private lastSavedBody: string | null = null;

  stringValue: string = '';
  numberValue: string = '';
  numberUnit: string = '';
  fromValue: string = '';
  toValue: string = '';
  rangeUnit: string = '';
  jsonValue: string = '';
  charTypeSelected: string = 'string';
  readonly dataSpaceCharacteristicTypes: string[] = [
    'credentialsConfiguration',
    'authorizationPolicy'
  ];
  private destroy$ = new Subject<void>();

  get dspEnable(): boolean {
    return environment.DSP_ENABLED && this.DATA_SPACE_ENABLED;
  }

  constructor(
    private router: Router,
    private cdr: ChangeDetectorRef,
    private localStorage: LocalStorageService,
    private eventMessage: EventMessageService,
    private elementRef: ElementRef,
    private prodSpecService: ProductSpecServiceService,
    private resSpecService: ResourceSpecServiceService,
    private servSpecService: ServiceSpecServiceService,
    private attachmentService: AttachmentServiceService,
    private translate: TranslateService,
  ) {
    this.eventMessage.messages$
    .pipe(takeUntil(this.destroy$))
    .subscribe(ev => {
      if(ev.type === 'ChangedSession') {
        this.initPartyInfo();
      } else if (ev.type === 'LeaveProductSpecEditorRequest') {
        this.onBackClick();
      }
    })
  }

  @HostListener('document:click')
  onClick() {
    if(this.showEmoji==true){
      this.showEmoji=false;
      this.cdr.detectChanges();
    }
    if(this.openCharMenuIdx !== null){
      this.openCharMenuIdx = null;
      this.cdr.detectChanges();
    }
    if(this.openItemMenuIdx !== null){
      this.openItemMenuIdx = null;
      this.cdr.detectChanges();
    }
    if(this.serviceDropdownOpen || this.resourceDropdownOpen){
      this.serviceDropdownOpen = false;
      this.resourceDropdownOpen = false;
      this.cdr.detectChanges();
    }
    if(this.usageMenuIdx !== null){
      this.usageMenuIdx = null;
      this.cdr.detectChanges();
    }
    if(this.usageMetricMenuIdx !== null){
      this.usageMetricMenuIdx = null;
      this.cdr.detectChanges();
    }
  }

  ngOnInit() {
    this.steps = this.getFormSteps();
    this.initPartyInfo();
    this.loadValidatedSpecs('service');
    this.loadValidatedSpecs('resource');
    if(this.prod){
      this.isEditMode = true;
      this.createdProdId = this.prod.id;
      this.generalForm.patchValue({
        name: this.prod.name || '',
        description: this.parseDescription(this.prod.description || ''),
        dspCompatible: !!this.prod.externalId
      });
      this.prodChars = (this.prod.productSpecCharacteristic || [])
        .filter((c:any) => !(c?.name || '').startsWith('Compliance:') && !this.isDataspaceOrDspCharacteristic(c))
        .map((c:any) => ({
          ...c,
          _lastUpdate: c._lastUpdate || this.prod.lastUpdate || new Date(),
          _isOptional: c._isOptional || false
        }));
      this.dataspaceChars = (this.prod.productSpecCharacteristic || [])
        .filter((c:any) => this.isDataspaceCharacteristic(c))
        .map((c:any) => ({
          ...c,
          _lastUpdate: c._lastUpdate || this.prod.lastUpdate || new Date(),
          _isOptional: c._isOptional || false
        }));
      this.loadDspConfigurationFromProd();
      this.linkedServiceSpecIds = (this.prod.serviceSpecification || []).map((s:any) => s?.id).filter(Boolean);
      this.linkedResourceSpecIds = (this.prod.resourceSpecification || []).map((r:any) => r?.id).filter(Boolean);
      this.loadAttachmentsFromProd();
      this.loadComplianceFromProd();
      this.dspExternalId = this.prod.externalId || null;
      this.highestStep = 1;
      this.lastSavedBody = this.serializeSaveBody();
      this.loadComplianceValidationStatus();
    }
    this.generalForm.get('dspCompatible')?.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => this.ensureDspExternalId());
  }

  private ensureDspExternalId(): void {
    if (this.isDspCompatibleSelected() && !this.dspExternalId) {
      this.dspExternalId = uuidv4();
    }
  }

  private loadAttachmentsFromProd(){
    const list: any[] = Array.isArray(this.prod?.attachment) ? this.prod.attachment : [];
    const profile = list.find(a => a?.name === 'Profile Picture');
    const picture = profile || list.find(a => (a?.attachmentType || '').startsWith('image'));
    if (picture?.url) {
      this.productImage = { name: picture.name && picture.name !== 'Profile Picture' ? picture.name : 'Product Image' };
      this.productImageUrl = picture.url;
      this.productImageRef = {
        ...picture,
        name: picture.name || 'Profile Picture',
        url: picture.url,
        attachmentType: picture.attachmentType || 'image/png'
      };
    }
    this.attachments = list
      .filter(a => a !== picture && !!a?.url)
      .map(a => ({
        ...a,
        name: a.name || 'Attachment',
        url: a.url,
        attachmentType: a.attachmentType
      }));
  }

  ngDoCheck(){
    const open = !!(this.itemModal.type || this.usageModal.isOpen || this.showSuccessModal || this.showLeaveModal);
    document.body.style.overflow = open ? 'hidden' : '';
  }

  ngOnDestroy(){
    this.specListRequest.service++;
    this.specListRequest.resource++;
    document.body.style.overflow = '';
    this.destroy$.next();
    this.destroy$.complete();
  }

  initPartyInfo(){
    let aux = this.localStorage.getObject('login_items') as LoginInfo;
    if(JSON.stringify(aux) != '{}' && (((aux.expire - moment().unix())-4) > 0)) {
      if(aux.logged_as==aux.id){
        this.partyId = aux.partyId;
      } else {
        let loggedOrg = aux.organizations.find((element: { id: any; }) => element.id == aux.logged_as)
        this.partyId = loggedOrg.partyId
      }
    }
  }

  goBack() {
    this.eventMessage.emitSellerProductSpec(true);
  }

  onBackClick(): void {
    if (this.hasUnsavedChanges()) {
      this.showLeaveModal = true;
    } else {
      this.goBack();
    }
  }

  hasAnyDraftData(): boolean {
    return !!(
      this.generalForm.value.name ||
      this.generalForm.value.description ||
      this.generalForm.value.dspCompatible ||
      this.productImage ||
      this.productImageRef?.url ||
      this.attachments.length > 0 ||
      this.howItWorks?.trim() ||
      this.keyFeatures.length > 0 ||
      this.businessBenefits.length > 0 ||
      this.useCases.length > 0 ||
      this.prodChars.length > 0 ||
      this.dataspaceChars.length > 0 ||
      this.endpointUrls.length > 0 ||
      this.linkedServiceSpecIds.length > 0 ||
      this.linkedResourceSpecIds.length > 0 ||
      this.faqs.length > 0 ||
      this.selfAttestationFile ||
      this.complianceFiles.length > 0
    );
  }

  /**
   * Whether the form holds data that has not been stored in the backend yet.
   * Before the first save any entered data counts; afterwards the current
   * body is compared with the one sent in the last successful save.
   */
  hasUnsavedChanges(): boolean {
    if (!this.isPersisted) return this.hasAnyDraftData();
    const current = this.serializeSaveBody();
    return current === null || current !== this.lastSavedBody;
  }

  cancelLeave(): void {
    this.showLeaveModal = false;
  }

  discardLeave(): void {
    this.showLeaveModal = false;
    this.goBack();
  }

  canSaveDraftProductSpec(): boolean {
    return !this.loading && !this.isUploading() && this.hasMandatoryInfo()
      && this.isDataspaceConfigSavable();
  }

  confirmLeave(): void {
    if (!this.canSaveDraftProductSpec()) {
      this.productImageTouched = true;
      this.generalForm.markAllAsTouched();
      return;
    }

    this.showLeaveModal = false;
    this.saveSpec(() => this.closeEditor(this.isEditMode ? 'CREATE_PROD_SPEC._update_success' : 'CREATE_PROD_SPEC._draft_saved'));
  }

  // ---------------------------------------------------------------------
  // Step by step persistence
  //
  // Nothing is stored until the mandatory steps (general info and product
  // details) are complete. Saving the product details step creates the spec
  // with a POST (lifecycleStatus Active); every later save sends a PATCH.
  // ---------------------------------------------------------------------

  get isPersisted(): boolean {
    return !!this.createdProdId;
  }

  /** Whether "Save and continue" on the current step stores data. */
  stepRequiresSave(): boolean {
    return this.isPersisted || this.currentStep >= this.steps.indexOf(this.stepLabels.details);
  }

  saveAndContinue(): void {
    this.advanceTo(this.currentStep + 1);
  }

  /** Moves forward to a step, saving the current data first when needed. */
  private advanceTo(index: number): void {
    if (this.loading) return;
    if (!this.validateCurrentStep()) {
      this.markCurrentStepTouched();
      return;
    }
    if (!this.stepRequiresSave()) {
      this.goToStep(index);
      return;
    }
    this.saveSpec(() => this.goToStep(index));
  }

  /** Saves the last step and asks whether to validate the spec now. */
  finishProduct(): void {
    if (this.loading || this.isUploading()) return;
    this.productImageTouched = true;
    if (!this.validateCurrentStep()) {
      this.markCurrentStepTouched();
      return;
    }
    this.saveSpec(() => {
      if ((this.prod?.lifecycleStatus || 'Active') === 'Active') {
        this.showSuccessModal = true;
      } else {
        this.closeEditor('CREATE_PROD_SPEC._update_success');
      }
    });
  }

  canValidateProduct(): boolean {
    return this.isPersisted && isProductSpecValidatable(this.prod, this.dspEnable);
  }

  validateProduct(): void {
    if (this.loading || !this.createdProdId || !this.canValidateProduct()) return;
    this.loading = true;
    this.prodSpecService.updateProdSpec({ lifecycleStatus: 'Launched' }, this.createdProdId).subscribe({
      next: () => {
        this.eventMessage.emitProviderStatsTransition({
          entity: 'productSpecification',
          previousLifecycleStatus: 'Active',
          nextLifecycleStatus: 'Launched'
        });
        this.closeEditor('CREATE_PROD_SPEC._validate_success');
      },
      error: (error: any) => this.onPersistError(error)
    });
  }

  /** "Later": everything is already saved, so just go back to the list. */
  closeReadyModal(): void {
    if (this.loading) return;
    this.closeEditor(this.isEditMode ? 'CREATE_PROD_SPEC._update_success' : 'CREATE_PROD_SPEC._draft_saved');
  }

  private closeEditor(messageKey: string): void {
    this.loading = false;
    this.showSuccessModal = false;
    this.eventMessage.emitSpecCreated(this.translate.instant(messageKey));
    this.eventMessage.emitSellerProductSpec(true);
  }

  isUploading(): boolean {
    return this.uploadingImage || this.uploadingAttachment || this.uploadingCompliance;
  }

  private hasMandatoryInfo(): boolean {
    return this.isGeneralInfoStepValid() && this.isProductDetailsStepValid();
  }

  private hasDspConfigInput(): boolean {
    const value = this.dspConfigForm.value as any;
    return ['upstreamAddress', 'transferPath', 'targetSpecification', 'serviceConfiguration', 'credentialsConfig', 'policyConfig']
      .some(key => !!(value[key] ?? '').toString().trim());
  }

  /**
   * DSP configuration is only sent once it is valid. A partially filled
   * configuration would be silently dropped, so saving is blocked instead.
   */
  private isDataspaceConfigSavable(): boolean {
    return !this.isDspCompatibleSelected() || this.dspConfigForm.valid || !this.hasDspConfigInput();
  }

  private markCurrentStepTouched(): void {
    if (this.isCurrentStep('general')) {
      this.productImageTouched = true;
      this.generalForm.markAllAsTouched();
    }
    if (this.isCurrentStep('dataspace')) {
      this.dspConfigForm.markAllAsTouched();
    }
  }

  /** Sends the user to the step that prevents the spec from being saved. */
  private showBlockingStep(): void {
    let key: ProductSpecStepKey = 'dataspace';
    if (!this.isGeneralInfoStepValid()) key = 'general';
    else if (!this.isProductDetailsStepValid()) key = 'details';
    const index = this.steps.indexOf(this.stepLabels[key]);
    if (index === -1) return;
    this.currentStep = index;
    this.highestStep = Math.max(this.highestStep, index);
    this.markCurrentStepTouched();
  }

  private buildSaveBody(): any {
    if (this.isPersisted) return this.buildProductUpdatePatch(false);
    this.buildProductToCreate();
    return this.productSpecToCreate;
  }

  private serializeSaveBody(): string | null {
    try {
      return JSON.stringify(this.buildSaveBody());
    } catch {
      return null;
    }
  }

  private saveSpec(onSaved: () => void): void {
    if (this.loading || this.isUploading()) return;
    if (!this.hasMandatoryInfo() || !this.isDataspaceConfigSavable()) {
      this.showBlockingStep();
      return;
    }

    let body: any;
    try {
      body = this.buildSaveBody();
    } catch (error) {
      this.onPersistError(error);
      return;
    }
    if (this.isPersisted && JSON.stringify(body) === this.lastSavedBody) {
      onSaved();
      return;
    }

    const isNew = !this.isPersisted;
    this.loading = true;
    const request$ = isNew
      ? this.prodSpecService.postProdSpec(body)
      : this.prodSpecService.updateProdSpec(body, this.createdProdId);
    request$.subscribe({
      next: (saved: any) => {
        this.onSpecSaved(saved, isNew);
        onSaved();
      },
      error: (error: any) => this.onPersistError(error)
    });
  }

  private onSpecSaved(saved: any, isNew: boolean): void {
    this.loading = false;
    if (saved?.id) {
      // Keep the server version: it holds the fields the backend fills in
      // (relatedParty, href, lastUpdate...) and is the base the next PATCH
      // is merged with. The PATCH body itself is still built from an
      // explicit list of fields, so those backend fields are never sent.
      this.createdProdId = saved.id;
      this.prod = saved;
      this.syncAttachmentsFromProd();
      const credential = Array.isArray(saved.productSpecCharacteristic)
        ? saved.productSpecCharacteristic.find((char: any) => char?.name === 'Compliance:VC')
        : null;
      this.setComplianceCredential(credential || null);
    }
    this.lastSavedBody = this.serializeSaveBody();
    if (isNew) {
      this.eventMessage.emitProviderStatsTransition({
        entity: 'productSpecification',
        previousLifecycleStatus: null,
        nextLifecycleStatus: 'Active'
      });
    }
  }

  private syncAttachmentsFromProd(): void {
    const saved: any[] = Array.isArray(this.prod?.attachment) ? this.prod.attachment : [];
    const merge = (local: any) => {
      const match = saved.find((attachment: any) => attachment?.url && attachment.url === local?.url);
      return match ? { ...this.cloneValue(match), ...local } : local;
    };
    if (this.productImageRef?.url) this.productImageRef = merge(this.productImageRef);
    this.attachments = this.attachments.map(merge);
  }

  private onPersistError(error: any){
    console.error('There was an error while saving the product spec!', error);
    this.errorMessage = this.getErrorMessage(error, 'CREATE_PROD_SPEC._save_error');
    this.loading = false;
    this.showError = true;
    setTimeout(() => { this.showError = false; }, 3000);
  }

  private getErrorMessage(error: any, fallbackKey: string): string {
    return error?.error?.error
      ? this.translate.instant('ERRORS._error_prefix', { message: error.error.error })
      : this.translate.instant(fallbackKey);
  }

  private fileSizeError(file: File): string | null {
    return file.size > environment.MAX_FILE_SIZE
      ? this.translate.instant('CREATE_PROD_SPEC._file_size_error')
      : null;
  }

  private uploadErrorMessage(error: any, fallbackKey: string): string {
    const body = error?.error;
    const reason = typeof body === 'string'
      ? body
      : [body?.error, body?.message, body?.detail].filter(value => typeof value === 'string').join(' ');
    const requestSizeError = error?.status === 400
      && /DATA_UPLOAD_MAX_MEMORY_SIZE|RequestDataTooBig|Request body exceeded|(?:request (?:body|entity)|payload) (?:is )?too large/i.test(reason);
    return this.translate.instant(error?.status === 413 || requestSizeError
      ? 'CREATE_PROD_SPEC._file_size_error'
      : fallbackKey);
  }

  onTypeChange(event: any) {
    const value = event.target.value;
    this.charTypeSelected = value;
    this.stringCharSelected = value=='string';
    this.numberCharSelected = value=='number';
    this.rangeCharSelected = value=='range';
    this.booleanCharSelected = value=='boolean';
    this.creatingChars=[];
    if(this.booleanCharSelected){
      this.booleanDefaultTrue=true;
      this.setBooleanDefaultValues();
    }
  }

  setBooleanDefaultValues(){
    this.creatingChars=[
      {
        isDefault:this.booleanDefaultTrue,
        value:true as any
      },
      {
        isDefault:!this.booleanDefaultTrue,
        value:false as any
      }
    ];
  }

  onBooleanDefaultChange(){
    if(this.booleanCharSelected){
      this.setBooleanDefaultValues();
    }
  }

  addCharValue(){
    if(this.isJsonCharacteristicType(this.charTypeSelected)){
      if(this.creatingChars.length > 0){
        this.errorMessage = this.translate.instant('CREATE_PROD_SPEC._json_single_value_error');
        this.showError = true;
        setTimeout(() => { this.showError = false; }, 3000);
        return;
      }
      try {
        this.creatingChars.push({ isDefault: true, value: JSON.parse(this.jsonValue) as any });
        this.jsonValue = '';
      } catch {
        this.errorMessage = this.translate.instant('CREATE_PROD_SPEC._invalid_json');
        this.showError = true;
        setTimeout(() => { this.showError = false; }, 3000);
      }
    } else if(this.stringCharSelected){
      if(this.creatingChars.length==0){
        this.creatingChars.push({ isDefault:true, value:this.stringValue as any })
      } else {
        this.creatingChars.push({ isDefault:false, value:this.stringValue as any })
      }
      this.stringValue='';
    } else if (this.numberCharSelected){
      if(this.creatingChars.length==0){
        this.creatingChars.push({ isDefault:true, value:this.numberValue as any, unitOfMeasure:this.numberUnit })
      } else {
        this.creatingChars.push({ isDefault:false, value:this.numberValue as any, unitOfMeasure:this.numberUnit })
      }
      this.numberUnit='';
      this.numberValue='';
    } else {
      if(this.creatingChars.length==0){
        this.creatingChars.push({ isDefault:true, valueFrom:this.fromValue as any, valueTo:this.toValue as any, unitOfMeasure:this.rangeUnit })
      } else {
        this.creatingChars.push({ isDefault:false, valueFrom:this.fromValue as any, valueTo:this.toValue as any, unitOfMeasure:this.rangeUnit })
      }
    }
    this.fromValue='';
    this.toValue='';
    this.rangeUnit='';
  }

  selectDefaultChar(char:any,idx:any){
    for(let i=0;i<this.creatingChars.length;i++){
      this.creatingChars[i].isDefault = (i==idx);
    }
  }

  saveChar(){
    if(this.charsForm.value.name!=null){
      const targetChars = this.currentCharacteristicList();
      const existing = this.editingCharIdx !== null ? targetChars[this.editingCharIdx] : null;
      const charData: any = {
        ...(existing || {}),
        id: existing ? (existing as any).id : 'urn:ngsi-ld:characteristic:'+uuidv4(),
        name: this.charsForm.value.name,
        description: this.charsForm.value.description != null ? this.charsForm.value.description : '',
        productSpecCharacteristicValue: this.mergeCharacteristicValues(
          (existing as any)?.productSpecCharacteristicValue || [],
          this.creatingChars
        ),
        _lastUpdate: new Date(),
        _isOptional: this.isDataspaceConfigurationStep() ? false : this.charIsOptional
      };
      const schemaLocation = this.getSchemaLocationForType(this.charTypeSelected);
      if (!['string', 'number', 'boolean', 'range'].includes(this.charTypeSelected)) {
        charData.valueType = this.charTypeSelected;
      } else {
        delete charData.valueType;
      }
      if (schemaLocation) {
        charData['@schemaLocation'] = schemaLocation;
      } else {
        delete charData['@schemaLocation'];
      }
      if(existing){
        targetChars[this.editingCharIdx as number] = charData;
        this.editingCharIdx = null;
      } else {
        this.editingCharIdx = null;
        targetChars.push(charData);
      }
    }

    this.charsForm.reset();
    this.creatingChars=[];
    this.showCreateChar=false;
    this.stringCharSelected=true;
    this.numberCharSelected=false;
    this.rangeCharSelected=false;
    this.booleanCharSelected=false;
    this.booleanDefaultTrue=true;
    this.charTypeSelected = this.getInitialCharacteristicTypeForCurrentStep();
    this.charIsOptional=false;
    this.refreshChars();
    this.cdr.detectChanges();
  }

  editChar(idx: number){
    const char: any = this.currentCharacteristicList()[idx];
    this.editingCharIdx = idx;
    this.charsForm.patchValue({
      name: char.name,
      description: char.description
    });
    this.charIsOptional = char._isOptional || false;
    this.creatingChars = (char.productSpecCharacteristicValue || []).map((v: any) => ({ ...v }));
    const vals = this.creatingChars as any[];
    const first = vals[0];
    this.charTypeSelected = char.valueType || 'string';
    const isBoolean = vals.length > 0 && vals.every(c =>
      c.value === true || c.value === false || c.value === 'true' || c.value === 'false');
    if(this.isJsonCharacteristicType(this.charTypeSelected)){
      this.stringCharSelected = false;
      this.numberCharSelected = false;
      this.rangeCharSelected = false;
      this.booleanCharSelected = false;
      this.jsonValue = '';
    } else if(first?.valueFrom !== undefined){
      this.charTypeSelected = 'range';
      this.stringCharSelected = false;
      this.numberCharSelected = false;
      this.rangeCharSelected = true;
      this.booleanCharSelected = false;
    } else if(isBoolean){
      this.charTypeSelected = 'boolean';
      this.stringCharSelected = false;
      this.numberCharSelected = false;
      this.rangeCharSelected = false;
      this.booleanCharSelected = true;
      const def = vals.find(c => c.isDefault);
      this.booleanDefaultTrue = def ? (def.value === true || def.value === 'true') : true;
    } else if(first?.unitOfMeasure){
      this.charTypeSelected = 'number';
      this.stringCharSelected = false;
      this.numberCharSelected = true;
      this.rangeCharSelected = false;
      this.booleanCharSelected = false;
    } else {
      this.charTypeSelected = 'string';
      this.stringCharSelected = true;
      this.numberCharSelected = false;
      this.rangeCharSelected = false;
      this.booleanCharSelected = false;
    }
    this.openCharMenuIdx = null;
    this.showCreateChar = true;
  }

  formatCharValues(prod: any, maxLength = 160): string {
    const values = prod.productSpecCharacteristicValue || [];
    return values.map((c: any) => {
      if(c.valueFrom !== undefined && c.valueFrom !== null){
        return `${c.valueFrom}-${c.valueTo}${c.unitOfMeasure ? ' ' + c.unitOfMeasure : ''}`;
      }
      const value = this.getValuePreview(c.value, maxLength);
      return c.unitOfMeasure ? `${value} ${c.unitOfMeasure}` : value;
    }).join(',');
  }

  getValuePreview(value: any, maxLength = 120): string {
    if (value === null || value === undefined) {
      return '';
    }

    let rawValue = '';
    if (typeof value === 'string') {
      rawValue = value;
    } else {
      try {
        rawValue = JSON.stringify(value);
      } catch {
        rawValue = String(value);
      }
    }

    return rawValue.length > maxLength ? `${rawValue.slice(0, maxLength)}...` : rawValue;
  }

  formatLastUpdate(date: any): string {
    if(!date) return '-';
    const d = new Date(date);
    const dd = String(d.getDate()).padStart(2,'0');
    const mm = String(d.getMonth()+1).padStart(2,'0');
    const yyyy = d.getFullYear();
    const hh = String(d.getHours()).padStart(2,'0');
    const mi = String(d.getMinutes()).padStart(2,'0');
    return `${dd}/${mm}/${yyyy} - ${hh}:${mi}`;
  }

  toggleCharMenu(idx: number, event: Event){
    event.stopPropagation();
    this.openCharMenuIdx = this.openCharMenuIdx === idx ? null : idx;
  }

  removeCharValue(char:any,idx:any){
    this.creatingChars.splice(idx, 1);
  }

  deleteChar(char:any){
    const targetChars = this.currentCharacteristicList();
    const index = targetChars.findIndex((item:any) => item.id === char.id);
    if (index !== -1) {
      targetChars.splice(index, 1);
      if(this.editingCharIdx === index){
        this.editingCharIdx = null;
        this.showCreateChar = false;
        this.charsForm.reset();
        this.refreshChars();
        this.charIsOptional = false;
      } else if(this.editingCharIdx !== null && this.editingCharIdx > index){
        this.editingCharIdx = this.editingCharIdx - 1;
      }
    }
    this.cdr.detectChanges();
  }

  buildProductToCreate(){
    if(this.generalForm.value.name!=null){
      const cleanChars = this.prodChars.map((c:any) => {
        const { _lastUpdate, _isOptional, ...rest } = c;
        return rest;
      });
      const dataspaceChars = this.dataspaceChars.map((c:any) => {
        const { _lastUpdate, _isOptional, ...rest } = c;
        return rest;
      });
      const allChars = [
        ...cleanChars,
        ...dataspaceChars,
        ...this.buildComplianceChars(),
        ...this.buildDspCharacteristics()
      ];
      const attachmentList = this.buildAttachmentPayload(false);

      this.productSpecToCreate = {
        name: this.generalForm.value.name,
        description: this.composeDescription(),
        version: '1.0',
        brand: this.generalForm.value.name,
        productNumber: '',
        lifecycleStatus: "Active",
        isBundle: false,
        productSpecCharacteristic: allChars,
        attachment: attachmentList,
        serviceSpecification: this.linkedServiceSpecIds.map(id => {
          const s = this.availableServiceSpecs.find((x:any) => x.id === id);
          return { id, href: s?.href || id, name: s?.name };
        }),
        resourceSpecification: this.linkedResourceSpecIds.map(id => {
          const r = this.availableResourceSpecs.find((x:any) => x.id === id);
          return { id, href: r?.href || id, name: r?.name };
        }),
        relatedParty: [
          {
            id: this.partyId,
            role: environment.SELLER_ROLE,
            "@referredType": ''
          }
        ],
      } as any;

      if (this.isDspCompatibleSelected()) {
        this.ensureDspExternalId();
        (this.productSpecToCreate as any).externalId = this.dspExternalId;
        (this.productSpecToCreate as any)['@schemaLocation'] = environment.DSP_SCHEMA;
      }
    }
  }

  private buildProductUpdatePatch(launch: boolean): ProductSpecification_Update {
    const patch: ProductSpecification_Update = {
      name: this.generalForm.value.name || '',
      description: this.composeDescription(),
      productSpecCharacteristic: this.buildMergedProductSpecCharacteristics(),
      attachment: this.buildAttachmentPayload(true),
      serviceSpecification: this.buildMergedSpecificationRefs('serviceSpecification', this.linkedServiceSpecIds, this.availableServiceSpecs),
      resourceSpecification: this.buildMergedSpecificationRefs('resourceSpecification', this.linkedResourceSpecIds, this.availableResourceSpecs)
    };

    if (launch) {
      patch.lifecycleStatus = 'Launched';
    }

    if (this.isDspCompatibleSelected()) {
      this.ensureDspExternalId();
      (patch as any).externalId = this.dspExternalId;
      (patch as any)['@schemaLocation'] = environment.DSP_SCHEMA;
    }

    this.productSpecToUpdate = patch;
    return patch;
  }

  private buildMergedProductSpecCharacteristics(): any[] {
    const normalChars = this.prodChars.map((char: any) => this.mergeCharacteristicForUpdate(char));
    const dataspaceChars = this.dataspaceChars.map((char: any) => this.mergeCharacteristicForUpdate(char));
    const complianceChars = this.buildComplianceChars().map((char: any) => this.mergeCharacteristicForUpdate(char));
    const dspChars = this.buildDspCharacteristics().map((char: any) => this.mergeCharacteristicForUpdate(char));
    return [...normalChars, ...dataspaceChars, ...complianceChars, ...dspChars];
  }

  private mergeCharacteristicForUpdate(char: any): any {
    const cleanChar = this.cleanCharacteristic(char);
    const original = this.findOriginalCharacteristic(cleanChar);
    if (!original) return cleanChar;

    return {
      ...this.cloneValue(original),
      ...cleanChar,
      productSpecCharacteristicValue: this.mergeCharacteristicValues(
        original.productSpecCharacteristicValue || [],
        cleanChar.productSpecCharacteristicValue || []
      )
    };
  }

  private cleanCharacteristic(char: any): any {
    const { _lastUpdate, _isOptional, ...cleanChar } = char || {};
    return this.cloneValue(cleanChar);
  }

  private findOriginalCharacteristic(char: any): any | null {
    const originals = Array.isArray(this.prod?.productSpecCharacteristic) ? this.prod.productSpecCharacteristic : [];
    return originals.find((candidate: any) =>
      (char?.id && candidate?.id === char.id) ||
      (!char?.id && char?.name && candidate?.name === char.name)
    ) || null;
  }

  private mergeCharacteristicValues(originalValues: any[], nextValues: any[]): any[] {
    return (nextValues || []).map((value: any, index: number) => {
      const original = value?.id
        ? originalValues.find((candidate: any) => candidate?.id === value.id)
        : originalValues[index];
      return {
        ...(original ? this.cloneValue(original) : {}),
        ...this.cloneValue(value)
      };
    });
  }

  private buildAttachmentPayload(preserveMetadata: boolean): any[] {
    const attachmentList: any[] = [];
    if (this.productImageRef?.url) {
      attachmentList.push(this.toAttachmentPayload(this.productImageRef, preserveMetadata));
    }
    this.attachments.forEach(a => {
      if (a?.url) {
        attachmentList.push(this.toAttachmentPayload(a, preserveMetadata));
      }
    });
    if (preserveMetadata) {
      const representedIds = new Set(attachmentList.map((attachment: any) => attachment?.id).filter(Boolean));
      const unrepresentedOriginals = (Array.isArray(this.prod?.attachment) ? this.prod.attachment : [])
        .filter((attachment: any) => attachment?.id && !representedIds.has(attachment.id) && !attachment?.url);
      attachmentList.push(...unrepresentedOriginals.map((attachment: any) => this.cloneValue(attachment)));
    }
    return attachmentList;
  }

  private toAttachmentPayload(attachment: any, preserveMetadata: boolean): any {
    if (!preserveMetadata) {
      return {
        name: attachment.name,
        url: attachment.url,
        attachmentType: attachment.attachmentType
      };
    }

    const payload = this.cloneValue(attachment);
    delete payload.size;
    delete payload._uploading;
    return {
      ...payload,
      name: attachment.name,
      url: attachment.url,
      attachmentType: attachment.attachmentType
    };
  }

  private buildMergedSpecificationRefs(field: 'serviceSpecification' | 'resourceSpecification', selectedIds: string[], availableSpecs: any[]): any[] {
    const originalRefs = Array.isArray(this.prod?.[field]) ? this.prod[field] : [];
    const selectedRefs = selectedIds.map(id => {
      const existing = originalRefs.find((ref: any) => ref?.id === id);
      if (existing) return this.cloneValue(existing);

      const spec = availableSpecs.find((item: any) => item?.id === id);
      return {
        id,
        href: spec?.href || id,
        name: spec?.name
      };
    });
    const unrepresentedOriginals = originalRefs
      .filter((ref: any) => !ref?.id)
      .map((ref: any) => this.cloneValue(ref));
    return [...selectedRefs, ...unrepresentedOriginals];
  }

  private cloneValue<T>(value: T): T {
    if (value === null || value === undefined) return value;
    return JSON.parse(JSON.stringify(value));
  }

  isDspCompatibleSelected(): boolean {
    return this.dspEnable && !!this.generalForm.get('dspCompatible')?.value;
  }

  isDataspaceConfigurationStep(): boolean {
    return this.isCurrentStep('dataspace');
  }

  isJsonCharacteristicType(type: string | undefined): boolean {
    return !!type && this.dataSpaceCharacteristicTypes.includes(type);
  }

  private isDataspaceCharacteristic(char: any): boolean {
    if (!char?.valueType) return false;
    if (char.valueType === 'credentialsConfiguration') return true;
    return char.valueType === 'authorizationPolicy' && !this.prod?.externalId;
  }

  private isDataspaceOrDspCharacteristic(char: any): boolean {
    const isDspChar = DSP_CHARS.includes(char?.valueType)
      && (this.prod?.externalId || char?.valueType !== 'authorizationPolicy');
    return this.isDataspaceCharacteristic(char) || isDspChar;
  }

  private currentCharacteristicList(): ProductSpecificationCharacteristic[] {
    return this.isDataspaceConfigurationStep() ? this.dataspaceChars : this.prodChars;
  }

  currentCharacteristics(): ProductSpecificationCharacteristic[] {
    return this.currentCharacteristicList();
  }

  getInitialCharacteristicTypeForCurrentStep(): string {
    return this.isDataspaceConfigurationStep() ? 'credentialsConfiguration' : 'string';
  }

  private getSchemaLocationForType(type: string): string | null {
    if (type === 'credentialsConfiguration' || type === 'credentialsConfig') {
      return 'https://raw.githubusercontent.com/FIWARE/contract-management/refs/heads/main/schemas/credentials/credentialConfigCharacteristic.json';
    }
    if (type === 'authorizationPolicy') {
      return 'https://raw.githubusercontent.com/FIWARE/contract-management/refs/heads/policy-support/schemas/odrl/policyCharacteristic.json';
    }
    return null;
  }

  private parseJsonControl(controlName: string): any {
    const raw = this.dspConfigForm.get(controlName)?.value || '';
    return typeof raw === 'string' ? JSON.parse(raw) : raw;
  }

  private buildDspCharacteristics(): any[] {
    if (!this.isDspCompatibleSelected()) return [];

    const dspValue = this.dspConfigForm.value;
    // Endpoint ids are created when the endpoint is added (or loaded), so
    // repeated saves keep the same characteristic ids.
    const chars: any[] = this.endpointUrls.map(endpoint => ({
      id: endpoint.id,
      description: endpoint.description,
      valueType: 'endpointUrl',
      name: endpoint.name,
      productSpecCharacteristicValue: [
        { value: endpoint.url as any, isDefault: true }
      ]
    }));

    // The spec can be saved before its dataspace step is filled in. The
    // configuration characteristics are only sent once that config is valid.
    if (!this.dspConfigForm.valid) return chars;

    chars.push(
      {
        id: 'upstreamAddress',
        name: 'Address of the upstream serving the data',
        valueType: 'upstreamAddress',
        productSpecCharacteristicValue: [
          { value: dspValue.upstreamAddress as any, isDefault: true }
        ]
      },
      {
        id: 'targetSpecification',
        name: 'Detailed specification of the ODRL target. Allows to offer services via OID4VC',
        valueType: 'targetSpecification',
        productSpecCharacteristicValue: [
          { value: this.parseJsonControl('targetSpecification'), isDefault: true }
        ]
      },
      {
        id: 'serviceConfiguration',
        name: 'Service config to be used in the credentials config service when provisioning transfers through OID4VC',
        valueType: 'serviceConfiguration',
        productSpecCharacteristicValue: [
          { value: this.parseJsonControl('serviceConfiguration'), isDefault: true }
        ]
      },
      {
        id: 'credentialsConfig',
        name: 'Credentials Config',
        valueType: 'credentialsConfig',
        '@schemaLocation': this.getSchemaLocationForType('credentialsConfig'),
        productSpecCharacteristicValue: [
          { value: this.parseJsonControl('credentialsConfig'), isDefault: true }
        ]
      },
      {
        id: 'policyConfig',
        name: 'Policy for creation of K8S clusters.',
        valueType: 'authorizationPolicy',
        '@schemaLocation': this.getSchemaLocationForType('authorizationPolicy'),
        productSpecCharacteristicValue: [
          { value: this.parseJsonControl('policyConfig'), isDefault: true }
        ]
      },
      {
        id: 'transferType',
        name: 'transferType',
        valueType: 'transferType',
        productSpecCharacteristicValue: [
          { value: dspValue.transferType as any, isDefault: true }
        ]
      }
    );

    if (dspValue.transferPath) {
      chars.push({
        id: 'transferPath',
        name: 'transferPath',
        valueType: 'transferPath',
        productSpecCharacteristicValue: [
          { value: dspValue.transferPath as any, isDefault: true }
        ]
      });
    }

    return chars;
  }

  private loadDspConfigurationFromProd(): void {
    if (!this.prod?.externalId || !Array.isArray(this.prod?.productSpecCharacteristic)) return;

    const patch: any = {};
    this.endpointUrls = [];
    this.prod.productSpecCharacteristic.forEach((char: any) => {
      const value = char?.productSpecCharacteristicValue?.[0]?.value ?? '';
      switch (char.valueType) {
        case 'endpointUrl':
          this.endpointUrls.push({
            id: char.id || uuidv4(),
            name: char.name || '',
            description: char.description || '',
            url: value
          });
          break;
        case 'upstreamAddress':
        case 'transferPath':
        case 'transferType':
          patch[char.valueType] = value;
          break;
        case 'targetSpecification':
        case 'serviceConfiguration':
        case 'credentialsConfig':
          patch[char.valueType] = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
          break;
        case 'authorizationPolicy':
          patch.policyConfig = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
          break;
      }
    });
    this.dspConfigForm.patchValue(patch);
  }

  refreshChars(){
    this.stringValue= '';
    this.numberValue = '';
    this.numberUnit = '';
    this.fromValue = '';
    this.toValue = '';
    this.rangeUnit = '';
    this.jsonValue = '';
    this.stringCharSelected=true;
    this.numberCharSelected=false;
    this.rangeCharSelected=false;
    this.booleanCharSelected=false;
    this.booleanDefaultTrue=true;
    this.charTypeSelected = this.getInitialCharacteristicTypeForCurrentStep();
    this.creatingChars=[];
  }

  openCreateChar(): void {
    this.editingCharIdx = null;
    this.charsForm.reset();
    this.charIsOptional = false;
    this.refreshChars();
    this.showCreateChar = true;
  }

  itemListFor(type: 'feature' | 'benefit' | 'usecase'){
    return type === 'feature' ? this.keyFeatures : type === 'benefit' ? this.businessBenefits : this.useCases;
  }

  itemDescriptionLimit(type: 'feature' | 'benefit' | 'usecase' | null): number {
    return type === 'usecase' ? 400 : 200;
  }

  openItemModal(type: 'feature' | 'benefit' | 'usecase', editIdx: number | null = null){
    if(editIdx !== null){
      const existing: any = this.itemListFor(type)[editIdx];
      this.itemModal = { type, name: existing?.name || '', description: existing?.description || '', icon: existing?.icon ?? null, editIdx };
    } else {
      this.itemModal = { type, name: '', description: '', icon: null, editIdx: null };
    }
  }

  closeItemModal(){
    this.itemModal = { type: null, name: '', description: '', icon: null, editIdx: null };
  }

  selectModalIcon(name: string){
    this.itemModal.icon = this.itemModal.icon === name ? null : name;
  }

  saveItemModal(){
    const name = (this.itemModal.name || '').trim();
    if(!name || !this.itemModal.type) return;
    const description = (this.itemModal.description || '').trim();
    if(this.itemModal.type === 'benefit'){
      const entry = { name, description };
      if(this.itemModal.editIdx !== null){
        this.businessBenefits[this.itemModal.editIdx] = entry;
      } else {
        this.businessBenefits.push(entry);
      }
    } else {
      const list = this.itemModal.type === 'feature' ? this.keyFeatures : this.useCases;
      const entry = { name, description, icon: this.itemModal.icon };
      if(this.itemModal.editIdx !== null){
        list[this.itemModal.editIdx] = entry;
      } else {
        list.push(entry);
      }
    }
    this.closeItemModal();
  }

  removeItem(type: 'feature' | 'benefit' | 'usecase', idx: number){
    this.itemListFor(type).splice(idx, 1);
    this.openItemMenuIdx = null;
  }

  toggleItemMenu(type: string, idx: number, event: Event){
    event.stopPropagation();
    if(this.openItemMenuIdx && this.openItemMenuIdx.type === type && this.openItemMenuIdx.idx === idx){
      this.openItemMenuIdx = null;
    } else {
      this.openItemMenuIdx = { type, idx };
    }
  }

  isItemMenuOpen(type: string, idx: number){
    return this.openItemMenuIdx?.type === type && this.openItemMenuIdx.idx === idx;
  }

  onProductImageSelected(event: Event){
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    input.value = '';

    // Cancel the previous selection and clear its reference before any async work.
    this.removeProductImage();
    this.productImageError = this.fileSizeError(file);
    if (this.productImageError) return;
    if (!ALLOWED_PRODUCT_IMAGE_TYPES.has(file.type)) {
      this.productImageError = this.translate.instant('CREATE_PROD_SPEC._image_invalid');
      return;
    }

    this.productImage = { name: file.name, size: file.size };
    this.uploadingImage = true;
    this.productImageUpload = this.readProductImage(file).pipe(
      switchMap(dataUrl => {
        this.productImageUrl = dataUrl;
        this.cdr.detectChanges();
        const fileBody = {
          content: { name: uuidv4() + '_' + file.name, data: dataUrl.split(',')[1] },
          contentType: file.type,
          isPublic: true
        };
        return this.attachmentService.uploadFile(fileBody).pipe(map(data => ({ data, dataUrl })));
      }),
      takeUntil(this.destroy$)
    ).subscribe({
      next: ({ data, dataUrl }) => {
        const serverUrl = data?.content;
        this.productImageRef = {
          name: 'Profile Picture',
          url: typeof serverUrl === 'string' && serverUrl.length > 0
            ? this.absoluteAssetUrl(serverUrl)
            : dataUrl,
          attachmentType: file.type
        };
        this.uploadingImage = false;
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        this.removeProductImage();
        this.productImageError = err instanceof InvalidProductImageError
          ? this.translate.instant('CREATE_PROD_SPEC._image_invalid')
          : this.uploadErrorMessage(err, 'CREATE_PROD_SPEC._image_upload_error');
        this.cdr.detectChanges();
      }
    });
  }

  private readProductImage(file: File): Observable<string> {
    return new Observable(observer => {
      const reader = new FileReader();
      const image = new Image();
      const reject = () => observer.error(new InvalidProductImageError());
      reader.onerror = reject;
      reader.onabort = reject;
      reader.onload = () => {
        const dataUrl = reader.result;
        if (typeof dataUrl !== 'string') {
          reject();
          return;
        }
        image.src = dataUrl;
        image.decode().then(() => {
          if (observer.closed) return;
          if (image.naturalWidth <= 0 || image.naturalHeight <= 0) {
            reject();
            return;
          }
          observer.next(dataUrl);
          observer.complete();
        }, reject);
      };
      try {
        reader.readAsDataURL(file);
      } catch {
        reject();
      }

      return () => {
        reader.onload = reader.onerror = reader.onabort = null;
        if (reader.readyState === FileReader.LOADING) reader.abort();
        image.removeAttribute('src');
      };
    });
  }

  removeProductImage(){
    this.productImageUpload?.unsubscribe();
    this.productImageUpload = null;
    this.uploadingImage = false;
    this.productImage = null;
    this.productImageUrl = null;
    this.productImageRef = null;
    this.productImageError = null;
    this.productImageTouched = true;
  }

  onAttachmentSelected(event: Event){
    const input = event.target as HTMLInputElement;
    if(input.files && input.files.length > 0){
      const files = Array.from(input.files);
      input.value = '';
      this.attachmentFileErrors = [];
      files.forEach(file => {
        const sizeError = this.fileSizeError(file);
        if (sizeError) {
          this.attachmentFileErrors.push({ name: file.name, message: sizeError });
          return;
        }
        const placeholder: any = { name: file.name, size: file.size, _uploading: true };
        this.attachments.push(placeholder);
        this.uploadingAttachment = true;
        const reader = new FileReader();
        reader.onload = (e: any) => {
          const dataUrl: string = e?.target?.result || '';
          const base64 = (dataUrl.split(',')[1]) || '';
          const fileBody = {
            content: { name: uuidv4() + '_' + file.name, data: base64 },
            contentType: file.type,
            isPublic: true
          };
          this.attachmentService.uploadFile(fileBody).subscribe({
            next: (data: any) => {
              const serverUrl = data?.content;
              placeholder.url = (typeof serverUrl === 'string' && serverUrl.length > 0)
                ? this.absoluteAssetUrl(serverUrl)
                : dataUrl;
              placeholder.attachmentType = file.type;
              placeholder._uploading = false;
              this.uploadingAttachment = this.attachments.some(a => (a as any)._uploading);
              this.cdr.detectChanges();
            },
            error: (err: any) => {
              this.uploadingAttachment = this.attachments.some(a => (a as any)._uploading && a !== placeholder);
              this.attachmentFileErrors.push({
                name: file.name,
                message: this.uploadErrorMessage(err, 'CREATE_PROD_SPEC._file_upload_error')
              });
              const idx = this.attachments.indexOf(placeholder);
              if (idx !== -1) this.attachments.splice(idx, 1);
              this.cdr.detectChanges();
            }
          });
        };
        reader.readAsDataURL(file);
      });
    }
  }

  removeAttachment(idx: number){
    this.attachments.splice(idx, 1);
  }

  selfAttestationFile: ComplianceFileEntry | null = null;
  complianceFiles: ComplianceFileEntry[] = [];
  selfAttestationError: string | null = null;
  complianceFileErrors: { name: string; message: string }[] = [];
  private selfAttestationUpload: Subscription | null = null;
  private complianceUploads = new Map<ComplianceFileEntry, Subscription>();
  private selfAttId: string | null = null;
  private selfAttOriginalChar: any = null;
  private complianceVCChar: any = null;
  /** Level of the compliance credential, null when the spec has none. */
  complianceLevel: ComplianceLevelInfo | null = null;

  showRequestValidationModal: boolean = false;
  /** Pending compliance validation (requested and not finished yet), if any. */
  validationInProgress: { requestedAt: string | null } | null = null;
  checkingValidationStatus = false;
  selectedISOS: any[] = [];

  get selfAtt(): any {
    if (!this.selfAttestationFile?.url) return null;
    return { id: this.selfAttId, name: 'Compliance:SelfAtt', productSpecCharacteristicValue: [{ isDefault: true, value: this.selfAttestationFile.url }] };
  }

  get additionalISOS(): any[] {
    return this.complianceFiles.filter(f => f.url).map(f => ({ id: f.id, name: f.charName || ('Compliance:' + f.name), url: f.url }));
  }

  private buildComplianceChars(): any[] {
    const chars: any[] = [];
    if (this.selfAttestationFile?.url) {
      chars.push({
        ...(this.selfAttOriginalChar || {}),
        id: this.selfAttId || (this.selfAttId = this.newCharacteristicId()),
        name: 'Compliance:SelfAtt',
        productSpecCharacteristicValue: this.mergeCharacteristicValues(
          this.selfAttOriginalChar?.productSpecCharacteristicValue || [],
          [{ isDefault: true, value: this.selfAttestationFile.url }]
        )
      });
    }
    this.complianceFiles.forEach(f => {
      if (f.url || f.originalChar) {
        chars.push({
          ...(f.originalChar || {}),
          id: f.id || f.originalChar?.id || (f.id = this.newCharacteristicId()),
          name: f.charName || f.originalChar?.name || `Compliance:${f.name}`,
          productSpecCharacteristicValue: f.url
            ? this.mergeCharacteristicValues(
              f.originalChar?.productSpecCharacteristicValue || [],
              [{ isDefault: true, value: f.url }]
            )
            : (f.originalChar?.productSpecCharacteristicValue || [])
        });
      }
    });
    if (this.complianceVCChar) chars.push(this.complianceVCChar);
    return chars;
  }

  private loadComplianceFromProd(){
    const chars: any[] = Array.isArray(this.prod?.productSpecCharacteristic) ? this.prod.productSpecCharacteristic : [];
    for (const char of chars) {
      const name = char?.name || '';
      const value = char?.productSpecCharacteristicValue?.[0]?.value;
      if (name === 'Compliance:SelfAtt') {
        this.selfAttId = char.id || this.newCharacteristicId();
        this.selfAttOriginalChar = JSON.parse(JSON.stringify(char));
        if (value) this.selfAttestationFile = { name: this.fileNameFromValue(value), url: value, id: char.id };
      } else if (name === 'Compliance:VC') {
        this.setComplianceCredential(char);
      } else if (name.startsWith('Compliance:')) {
        this.complianceFiles.push({
          name: this.fileNameFromValue(value),
          url: value,
          id: char.id || this.newCharacteristicId(),
          charName: name,
          originalChar: JSON.parse(JSON.stringify(char))
        });
      }
    }
  }

  /**
   * The compliance credential is issued by the compliance service. It is kept
   * as is (and sent back untouched in each PATCH); only its level is read.
   */
  private setComplianceCredential(char: any): void {
    this.complianceVCChar = char ? JSON.parse(JSON.stringify(char)) : null;
    const token = this.complianceVCChar?.productSpecCharacteristicValue?.[0]?.value;
    this.complianceLevel = complianceLevelInfo(extractComplianceLevelFromVcToken(token));
  }

  private newCharacteristicId(): string {
    return `urn:ngsi-ld:characteristic:${uuidv4()}`;
  }

  private fileNameFromValue(value: string): string {
    if (!value) return 'Self attestation';
    const last = value.split('/').pop() || value;
    let decoded = last;
    try { decoded = decodeURIComponent(last); } catch { }
    const underscore = decoded.indexOf('_');
    return underscore > -1 ? decoded.slice(underscore + 1) : decoded;
  }

  private isComplianceStep(index: number): boolean {
    return this.stepKeyAt(index) === 'compliance';
  }

  /** Validation is in progress, or already finished (the spec has the credential). */
  isComplianceValidationRequested(): boolean {
    return !!this.validationInProgress || !!this.complianceVCChar;
  }

  hasSelfAttestation(): boolean {
    return !!this.selfAttestationFile?.url;
  }

  get uploadingCompliance(): boolean {
    return !!this.selfAttestationFile?._uploading || this.complianceFiles.some(file => file._uploading);
  }

  downloadSelfAttestationTemplate(){
    const link = document.createElement('a');
    link.href = 'assets/documents/self-attestation-template.docx';
    link.download = 'self-attestation-template.docx';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  requestValidation(){
    if (!this.canRequestValidation()) return;
    // The certificate request is built from the saved spec (it needs its id),
    // so save the current data first. saveSpec skips the request when nothing
    // changed since the last save.
    this.saveSpec(() => { this.showRequestValidationModal = true; });
  }

  canRequestValidation(): boolean {
    return this.hasSelfAttestation() && !this.loading && !this.isUploading()
      && !this.checkingValidationStatus && !this.validationInProgress;
  }

  closeRequestValidationModal(){
    this.showRequestValidationModal = false;
  }

  /** The drawer sent the request, or the proxy said one is already in progress. */
  onValidationRequested(requestedAt: string | null){
    this.validationInProgress = { requestedAt };
  }

  /**
   * Asks the proxy whether a validation of this spec is already in progress.
   * A new spec cannot have one, so this is only needed for existing specs. If
   * the check fails the button stays enabled: the proxy still rejects a
   * duplicate request (409), which the drawer reports.
   */
  private loadComplianceValidationStatus(){
    const specId = this.createdProdId;
    if (!specId) return;
    this.checkingValidationStatus = true;
    this.prodSpecService.getComplianceValidationStatus(specId)
      .pipe(takeUntil(this.destroy$), finalize(() => this.checkingValidationStatus = false))
      .subscribe({
        next: status => {
          this.validationInProgress = status?.inProgress ? { requestedAt: status.requestedAt || null } : null;
        },
        error: error => console.error('There was an error while checking the compliance validation status!', error)
      });
  }

  private complianceDocumentType(file: File): string | null {
    const extension = file.name.split('.').pop()?.toLowerCase() || '';
    const contentType = COMPLIANCE_DOCUMENT_TYPES.get(extension);
    // Some browsers provide no MIME type. Use the allowed extension in that
    // case, but reject any supplied MIME type that conflicts with it.
    return contentType && (!file.type || file.type.toLowerCase() === contentType) ? contentType : null;
  }

  private uploadComplianceFile(file: File, contentType: string): Observable<string> {
    return new Observable<string>(observer => {
      const reader = new FileReader();
      const reject = () => observer.error(reader.error || new Error('Could not read the document'));
      reader.onerror = reader.onabort = reject;
      reader.onload = () => {
        if (typeof reader.result !== 'string') {
          reject();
          return;
        }
        observer.next(reader.result);
        observer.complete();
      };
      try {
        reader.readAsDataURL(file);
      } catch (error) {
        observer.error(error);
      }
      return () => {
        reader.onload = reader.onerror = reader.onabort = null;
        if (reader.readyState === FileReader.LOADING) reader.abort();
      };
    }).pipe(
      switchMap(dataUrl => {
        const fileBody = {
          content: { name: uuidv4() + '_' + file.name, data: dataUrl.split(',')[1] },
          contentType,
          isPublic: true
        };
        return this.attachmentService.uploadFile(fileBody).pipe(
          map(data => typeof data?.content === 'string' && data.content.length > 0 ? data.content : dataUrl)
        );
      }),
      takeUntil(this.destroy$)
    );
  }

  onSelfAttestationSelected(event: Event){
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    input.value = '';
    this.selfAttestationError = this.fileSizeError(file);
    if (this.selfAttestationError) return;
    const contentType = this.complianceDocumentType(file);
    if (!contentType) {
      this.selfAttestationError = this.translate.instant('CREATE_PROD_SPEC._compliance_document_type_error');
      return;
    }

    this.removeSelfAttestation();
    this.selfAttId = this.newCharacteristicId();
    const entry: ComplianceFileEntry = { name: file.name, size: file.size, _uploading: true };
    this.selfAttestationFile = entry;
    const upload = new Subscription();
    this.selfAttestationUpload = upload;
    upload.add(this.uploadComplianceFile(file, contentType).subscribe({
      next: url => {
        entry.url = url;
        entry._uploading = false;
        this.cdr.detectChanges();
      },
      error: error => {
        this.removeSelfAttestation();
        this.selfAttestationError = this.uploadErrorMessage(error, 'CREATE_PROD_SPEC._file_upload_error');
        this.cdr.detectChanges();
      }
    }));
  }

  removeSelfAttestation(){
    this.selfAttestationUpload?.unsubscribe();
    this.selfAttestationUpload = null;
    this.selfAttestationFile = null;
    this.selfAttId = null;
    this.selfAttestationError = null;
  }

  onComplianceFileSelected(event: Event){
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files || []);
    if (!files.length) return;
    input.value = '';
    this.complianceFileErrors = [];
    files.forEach(file => {
      const sizeError = this.fileSizeError(file);
      if (sizeError) {
        this.complianceFileErrors.push({ name: file.name, message: sizeError });
        return;
      }
      const contentType = this.complianceDocumentType(file);
      if (!contentType) {
        this.complianceFileErrors.push({
          name: file.name,
          message: this.translate.instant('CREATE_PROD_SPEC._compliance_document_type_error')
        });
        return;
      }

      const entry: ComplianceFileEntry = { name: file.name, size: file.size, _uploading: true, id: this.newCharacteristicId() };
      this.complianceFiles.push(entry);
      const upload = new Subscription();
      this.complianceUploads.set(entry, upload);
      upload.add(this.uploadComplianceFile(file, contentType).pipe(
        finalize(() => this.complianceUploads.delete(entry))
      ).subscribe({
        next: url => {
          entry.url = url;
          entry._uploading = false;
          this.cdr.detectChanges();
        },
        error: error => {
          const index = this.complianceFiles.indexOf(entry);
          if (index !== -1) this.complianceFiles.splice(index, 1);
          this.complianceFileErrors.push({ name: file.name, message: this.uploadErrorMessage(error, 'CREATE_PROD_SPEC._file_upload_error') });
          this.cdr.detectChanges();
        }
      }));
    });
  }

  removeComplianceFile(idx: number){
    const entry = this.complianceFiles[idx];
    this.complianceUploads.get(entry)?.unsubscribe();
    this.complianceUploads.delete(entry);
    this.complianceFiles.splice(idx, 1);
  }

  private composeDescription(): string {
    const overview = (this.generalForm.value.description ?? '').toString();
    const sections = this.serializeProductDetails();
    if (!sections) return overview;
    return `${overview}\n${PRODUCT_DETAILS_START}\n${sections}\n${PRODUCT_DETAILS_END}`;
  }

  private serializeProductDetails(): string {
    const parts: string[] = [];
    if (this.howItWorks?.trim()) {
      parts.push(`<section data-dome-section="how-it-works" data-text="${this.attr(this.howItWorks)}"><h3>${this.esc(this.translate.instant('CREATE_PROD_SPEC._how_it_works'))}</h3><p>${this.esc(this.howItWorks)}</p></section>`);
    }
    parts.push(this.serializeItemSection('key-features', this.translate.instant('CREATE_PROD_SPEC._key_features'), this.keyFeatures, true));
    parts.push(this.serializeItemSection('business-benefits', this.translate.instant('CREATE_PROD_SPEC._business_benefits'), this.businessBenefits, false));
    parts.push(this.serializeItemSection('use-cases', this.translate.instant('CREATE_PROD_SPEC._use_cases'), this.useCases, true));
    parts.push(this.serializeFaqs());
    return parts.filter(Boolean).join('\n');
  }

  private serializeFaqs(): string {
    if (!this.faqs || this.faqs.length === 0) return '';
    const lis = this.faqs.map(f =>
      `<li data-q="${this.attr(f.question)}" data-a="${this.attr(f.answer)}"><strong>${this.esc(f.question)}</strong><p>${this.esc(f.answer)}</p></li>`
    ).join('');
    return `<section data-dome-section="faqs"><h3>${this.esc(this.translate.instant('CREATE_PROD_SPEC._faqs'))}</h3><ul>${lis}</ul></section>`;
  }

  private serializeItemSection(key: string, title: string, items: any[], withIcon: boolean): string {
    if (!items || items.length === 0) return '';
    const lis = items.map(it => {
      const icon = withIcon && it.icon ? ` data-icon="${this.attr(it.icon)}"` : '';
      const desc = it.description ? `: ${this.esc(it.description)}` : '';
      return `<li data-name="${this.attr(it.name)}" data-desc="${this.attr(it.description || '')}"${icon}><strong>${this.esc(it.name)}</strong>${desc}</li>`;
    }).join('');
    return `<section data-dome-section="${key}"><h3>${this.esc(title)}</h3><ul>${lis}</ul></section>`;
  }

  private parseDescription(raw: string): string {
    const parsed = parseProductSpecDescription(raw);
    this.howItWorks = parsed.howItWorks;
    this.keyFeatures = parsed.keyFeatures;
    this.businessBenefits = parsed.businessBenefits;
    this.useCases = parsed.useCases;
    this.faqs = parsed.faqs.map(faq => ({ ...faq, expanded: false }));
    return parsed.overview;
  }

  private esc(s: string): string {
    return (s ?? '').toString().replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  private attr(s: string): string {
    return this.esc(s).replace(/"/g, '&quot;');
  }

  private absoluteAssetUrl(url: string): string {
    if (!url) return url;
    if (url.startsWith('data:')) return url;
    const base = (environment.BASE_URL || '').replace(/\/+$/, '');
    if (url.startsWith('http://') || url.startsWith('https://')) {
      try {
        const parsed = new URL(url);
        const pageHost = typeof window !== 'undefined' ? window.location.host : '';
        if (base && parsed.host === pageHost) {
          return base + parsed.pathname + parsed.search;
        }
      } catch {}
      return url;
    }
    const path = url.startsWith('/') ? url : '/' + url;
    return base + path;
  }

  formatFileSize(bytes: number | undefined): string {
    if(bytes == null) return '';
    if(bytes < 1024) return bytes + ' B';
    if(bytes < 1024*1024) return (bytes / 1024).toFixed(0) + ' KB';
    return (bytes / (1024*1024)).toFixed(1) + ' MB';
  }

  hasLongWord(str: string | undefined, threshold = 20) {
    if(str){
      return str.split(/\s+/).some(word => word.length > threshold);
    } else {
      return false
    }
  }

  goToStep(index: number) {
    if (index > this.currentStep) {
      if (!this.validateCurrentStep()) {
        this.markCurrentStepTouched();
        return;
      }
    }

    this.currentStep = index;
    if(this.currentStep>this.highestStep){
      this.highestStep=this.currentStep
    }
    this.refreshChars();
  }

  validateCurrentStep(): boolean {
    if (this.isCurrentStep('general')) {
      return this.isGeneralInfoStepValid();
    }
    if (this.isCurrentStep('details')) {
      return this.isProductDetailsStepValid();
    }
    if (this.isCurrentStep('dataspace') && this.isDspCompatibleSelected()) {
      return this.endpointUrls.length > 0 && this.dspConfigForm.valid;
    }
    return true;
  }

  canNavigate(index: number) {
    if (index === this.currentStep || index === 0) return true;
    if (index <= this.highestStep) return true;
    // In create mode the stepper only goes back to steps already reached;
    // new steps are reached with "Save and continue".
    if (!this.isEditMode) return false;
    return this.isGeneralInfoStepValid();
  }

  handleStepClick(index: number): void {
    // The stepper only navigates; data is saved only with the Save button.
    if (this.loading || !this.canNavigate(index)) return;
    this.goToStep(index);
  }

  private getFormSteps(): string[] {
    const steps = [
      this.stepLabels.general,
      this.stepLabels.details,
      this.stepLabels.config
    ];
    if (this.DATA_SPACE_ENABLED) {
      steps.push(this.stepLabels.dataspace);
    }
    steps.push(
      this.stepLabels.service,
      this.stepLabels.resource,
      this.stepLabels.faqs,
      this.stepLabels.compliance
    );
    return steps;
  }

  isCurrentStep(key: ProductSpecStepKey): boolean {
    return this.steps[this.currentStep] === this.stepLabels[key];
  }

  stepKeyAt(index: number): ProductSpecStepKey | null {
    const label = this.steps[index];
    return (Object.keys(this.stepLabels) as ProductSpecStepKey[])
      .find(key => this.stepLabels[key] === label) || null;
  }

  optionalSteps = [
    this.stepLabels.config,
    this.stepLabels.service,
    this.stepLabels.resource,
    this.stepLabels.faqs,
    this.stepLabels.compliance
  ];

  isOptionalStep(index: number): boolean {
    const label = this.steps[index];
    return this.optionalSteps.includes(label)
      || (label === this.stepLabels.dataspace && !this.isDspCompatibleSelected());
  }

  completedStep(index: number): boolean {
    // Compliance stays optional for saving and navigation, but the stepper
    // shows it as pending until validation has been requested.
    if (this.isComplianceStep(index)) return this.isComplianceValidationRequested();
    if (this.isOptionalStep(index)) return this.isEditMode || this.stepHasContent(index) || index < this.highestStep;
    switch (this.stepKeyAt(index)) {
      case 'general':
        return this.isGeneralInfoStepValid();
      case 'details':
        return this.isProductDetailsStepValid();
      case 'dataspace':
        return this.isDspCompatibleSelected() ? this.endpointUrls.length > 0 && this.dspConfigForm.valid : this.stepHasContent(index);
      default: return this.stepHasContent(index);
    }
  }

  isGeneralInfoStepValid(): boolean {
    return !!this.generalForm?.valid && this.isProductImageValid();
  }

  isProductDetailsStepValid(): boolean {
    const description = (this.generalForm.get('description')?.value || '').trim();
    return !!description
      && (this.generalForm.get('description')?.valid || false)
      && !!this.howItWorks?.trim();
  }

  isProductImageValid(): boolean {
    return !!this.productImageRef?.url && !this.uploadingImage;
  }

  showProductImageRequiredError(): boolean {
    return this.productImageTouched && !this.uploadingImage && !this.isProductImageValid();
  }

  private stepHasContent(index: number): boolean {
    switch (this.stepKeyAt(index)) {
      case 'details': return !!this.howItWorks?.trim() || this.keyFeatures.length > 0
        || this.businessBenefits.length > 0 || this.useCases.length > 0;
      case 'config': return this.prodChars.length > 0;
      case 'dataspace': return this.dataspaceChars.length > 0 || this.endpointUrls.length > 0;
      case 'service': return this.linkedServiceSpecIds.length > 0;
      case 'resource': return this.linkedResourceSpecIds.length > 0;
      case 'faqs': return this.faqs.length > 0;
      default: return false;
    }
  }

  stepHasWarning(index: number): boolean {
    if (this.completedStep(index)) return false;
    if (this.currentStep === index) return false;
    if (this.isComplianceStep(index)) {
      // Wait for the status check of an existing spec before warning.
      if (this.checkingValidationStatus) return false;
    } else if (this.isOptionalStep(index)) return false;
    if (this.isEditMode) return true;
    return index < this.highestStep;
  }

  stepShowCheck(index: number): boolean {
    if (this.currentStep === index) return false;
    if (this.stepHasWarning(index)) return false;
    return this.completedStep(index);
  }

  stepCircleClasses(index: number): string {
    if (this.currentStep === index) return 'bg-primary-100 text-offerings-on-dark';
    if (this.stepHasWarning(index)) return 'bg-status-warning-border text-offerings-on-dark';
    if (this.completedStep(index)) return 'text-offerings-on-dark';
    return 'bg-offerings-surface border-2 border-offerings-border-strong text-offerings-muted-text';
  }

  stepCircleColor(index: number): string | null {
    if (this.stepShowCheck(index)) return 'rgb(var(--theme-status-complete-bg))';
    return null;
  }

  stepLabelClasses(index: number): string {
    if (this.currentStep === index) return 'text-primary-100';
    if (this.stepHasWarning(index)) return 'text-status-warning-text';
    if (this.completedStep(index)) return 'text-status-success-text';
    return 'text-offerings-body';
  }

  @HostListener('document:visibilitychange')
  refreshCurrentSpecList(){
    if (document.visibilityState !== 'visible') return;
    if (this.isCurrentStep('service')) this.loadValidatedSpecs('service');
    if (this.isCurrentStep('resource')) this.loadValidatedSpecs('resource');
  }

  private async loadValidatedSpecs(kind: 'service' | 'resource'){
    const request = ++this.specListRequest[kind];
    const isService = kind === 'service';
    try {
      const specs = isService
        ? await this.servSpecService.getServiceSpecByUser(0, ['Launched'], this.partyId, '-lastUpdate')
        : await this.resSpecService.getResourceSpecByUser(0, ['Launched'], this.partyId, '-lastUpdate');
      if (request !== this.specListRequest[kind] || !Array.isArray(specs)) return;

      const selectedIds = isService ? this.linkedServiceSpecIds : this.linkedResourceSpecIds;
      const previous = isService ? this.availableServiceSpecs : this.availableResourceSpecs;
      const original = isService ? this.prod?.serviceSpecification : this.prod?.resourceSpecification;
      const options = new Map(specs.map(spec => [spec.id, spec]));
      for (const spec of [...previous, ...(original || [])]) {
        if (spec?.id && selectedIds.includes(spec.id) && !options.has(spec.id)) options.set(spec.id, spec);
      }
      if (isService) this.availableServiceSpecs = Array.from(options.values());
      else this.availableResourceSpecs = Array.from(options.values());
      this.cdr.detectChanges();
    } catch {
      // Keep the current options and their selection when a refresh fails.
    }
  }

  openServiceDropdown(event: Event){
    event.stopPropagation();
    this.serviceDropdownOpen = true;
    this.resourceDropdownOpen = false;
  }

  openResourceDropdown(event: Event){
    event.stopPropagation();
    this.resourceDropdownOpen = true;
    this.serviceDropdownOpen = false;
  }

  toggleLinkedService(id: string){
    const idx = this.linkedServiceSpecIds.indexOf(id);
    if(idx !== -1){ this.linkedServiceSpecIds.splice(idx, 1); }
    else { this.linkedServiceSpecIds.push(id); }
  }

  removeLinkedService(id: string){
    const idx = this.linkedServiceSpecIds.indexOf(id);
    if(idx !== -1){ this.linkedServiceSpecIds.splice(idx, 1); }
  }

  toggleLinkedResource(id: string){
    const idx = this.linkedResourceSpecIds.indexOf(id);
    if(idx !== -1){ this.linkedResourceSpecIds.splice(idx, 1); }
    else { this.linkedResourceSpecIds.push(id); }
  }

  removeLinkedResource(id: string){
    const idx = this.linkedResourceSpecIds.indexOf(id);
    if(idx !== -1){ this.linkedResourceSpecIds.splice(idx, 1); }
  }

  isServiceSelected(id: string){ return this.linkedServiceSpecIds.indexOf(id) !== -1; }
  isResourceSelected(id: string){ return this.linkedResourceSpecIds.indexOf(id) !== -1; }

  serviceSpecById(id: string){ return this.availableServiceSpecs.find(s => s.id === id); }
  resourceSpecById(id: string){ return this.availableResourceSpecs.find(r => r.id === id); }

  filteredServiceSpecs(){
    const q = (this.serviceSearch || '').toLowerCase();
    if(!q) return this.availableServiceSpecs;
    return this.availableServiceSpecs.filter(s => (s.name || '').toLowerCase().includes(q));
  }

  filteredResourceSpecs(){
    const q = (this.resourceSearch || '').toLowerCase();
    if(!q) return this.availableResourceSpecs;
    return this.availableResourceSpecs.filter(r => (r.name || '').toLowerCase().includes(q));
  }

  formatSpecDate(date: any): string {
    if(!date) return '';
    const d = new Date(date);
    const dd = String(d.getDate()).padStart(2,'0');
    const mm = String(d.getMonth()+1).padStart(2,'0');
    const yyyy = d.getFullYear();
    const hh = String(d.getHours()).padStart(2,'0');
    const mi = String(d.getMinutes()).padStart(2,'0');
    return `${dd}/${mm}/${yyyy} - ${hh}:${mi}`;
  }

  addEndpointUrl(): void {
    const url = this.newEndpointUrl.trim();
    const description = this.newEndpointDescription.trim();
    const name = this.newEndpointName.trim();
    if (!url || !description || !name) return;
    this.endpointUrls = [...this.endpointUrls, { url, description, name, id: uuidv4() }];
    this.newEndpointUrl = '';
    this.newEndpointDescription = '';
    this.newEndpointName = '';
  }

  removeEndpointUrl(idx: number): void {
    this.endpointUrls = this.endpointUrls.filter((_, i) => i !== idx);
  }

  openUsageModal(editIdx: number | null = null){
    if(editIdx !== null){
      const u = this.usageSpecs[editIdx];
      this.usageModal = {
        isOpen: true,
        editIdx,
        name: u?.name || '',
        description: u?.description || '',
        metrics: u?.metrics ? u.metrics.map(m => ({ ...m })) : [],
        metricFormOpen: false, metricName: '', metricDescription: '', metricEditIdx: null
      };
    } else {
      this.usageModal = { isOpen: true, editIdx: null, name: '', description: '', metrics: [], metricFormOpen: true, metricName: '', metricDescription: '', metricEditIdx: null };
    }
    this.usageMenuIdx = null;
  }

  closeUsageModal(){
    this.usageModal = { isOpen: false, editIdx: null, name: '', description: '', metrics: [], metricFormOpen: false, metricName: '', metricDescription: '', metricEditIdx: null };
  }

  startAddMetric(){
    this.usageModal.metricFormOpen = true;
    this.usageModal.metricName = '';
    this.usageModal.metricDescription = '';
    this.usageModal.metricEditIdx = null;
  }

  saveCurrentMetric(){
    const name = (this.usageModal.metricName || '').trim();
    if(!name) return;
    const entry = { name, description: (this.usageModal.metricDescription || '').trim() };
    if(this.usageModal.metricEditIdx !== null){
      this.usageModal.metrics[this.usageModal.metricEditIdx] = entry;
    } else {
      this.usageModal.metrics.push(entry);
    }
    this.usageModal.metricFormOpen = false;
    this.usageModal.metricName = '';
    this.usageModal.metricDescription = '';
    this.usageModal.metricEditIdx = null;
  }

  editMetric(idx: number){
    const m = this.usageModal.metrics[idx];
    this.usageModal.metricFormOpen = true;
    this.usageModal.metricName = m?.name || '';
    this.usageModal.metricDescription = m?.description || '';
    this.usageModal.metricEditIdx = idx;
    this.usageMetricMenuIdx = null;
  }

  removeMetric(idx: number){
    this.usageModal.metrics.splice(idx, 1);
    if(this.usageModal.metricEditIdx === idx){
      this.usageModal.metricFormOpen = false;
      this.usageModal.metricEditIdx = null;
    } else if(this.usageModal.metricEditIdx !== null && this.usageModal.metricEditIdx > idx){
      this.usageModal.metricEditIdx = this.usageModal.metricEditIdx - 1;
    }
    this.usageMetricMenuIdx = null;
  }

  toggleMetricMenu(idx: number, event: Event){
    event.stopPropagation();
    this.usageMetricMenuIdx = this.usageMetricMenuIdx === idx ? null : idx;
  }

  saveUsageSpec(){
    const name = (this.usageModal.name || '').trim();
    if(!name) return;
    const entry = {
      name,
      description: (this.usageModal.description || '').trim(),
      metrics: this.usageModal.metrics.map(m => ({ ...m }))
    };
    if(this.usageModal.editIdx !== null){
      this.usageSpecs[this.usageModal.editIdx] = entry;
    } else {
      this.usageSpecs.push(entry);
    }
    this.closeUsageModal();
  }

  removeUsageSpec(idx: number){
    this.usageSpecs.splice(idx, 1);
    this.usageMenuIdx = null;
  }

  toggleUsageMenu(idx: number, event: Event){
    event.stopPropagation();
    this.usageMenuIdx = this.usageMenuIdx === idx ? null : idx;
  }

  addFaq(){
    this.faqs.forEach(f => f.expanded = false);
    this.faqs.push({ question: '', answer: '', expanded: true });
  }

  removeFaq(idx: number){
    this.faqDeleteIdx = idx;
  }

  cancelDeleteFaq(){
    this.faqDeleteIdx = null;
  }

  confirmDeleteFaq(){
    if(this.faqDeleteIdx !== null){
      this.faqs.splice(this.faqDeleteIdx, 1);
    }
    this.faqDeleteIdx = null;
  }

  toggleFaq(idx: number){
    const wasExpanded = this.faqs[idx]?.expanded;
    this.faqs.forEach((f, i) => f.expanded = (i === idx ? !wasExpanded : false));
  }

  onFaqDragStart(event: DragEvent, idx: number){
    this.draggingFaqIdx = idx;
    if(event.dataTransfer){
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', String(idx));
    }
  }

  onFaqDragOver(event: DragEvent){
    event.preventDefault();
    if(event.dataTransfer){ event.dataTransfer.dropEffect = 'move'; }
  }

  onFaqDrop(event: DragEvent, targetIdx: number){
    event.preventDefault();
    const sourceIdx = this.draggingFaqIdx;
    this.draggingFaqIdx = null;
    if(sourceIdx === null || sourceIdx === targetIdx) return;
    const item = this.faqs.splice(sourceIdx, 1)[0];
    this.faqs.splice(targetIdx, 0, item);
  }

  onFaqDragEnd(){
    this.draggingFaqIdx = null;
  }
}
