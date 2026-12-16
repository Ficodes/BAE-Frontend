import { Component, OnInit, ChangeDetectorRef, ElementRef, ViewChild, AfterViewInit, HostListener, OnChanges, OnDestroy } from '@angular/core';
import { LoginInfo } from 'src/app/models/interfaces';
import { ApiServiceService } from 'src/app/services/product-service.service';
import { AccountServiceService } from 'src/app/services/account-service.service';
import {LocalStorageService} from "src/app/services/local-storage.service";
import { FormGroup, FormControl, Validators, AbstractControl } from '@angular/forms';
import { phoneNumbers, countries, euCountries } from 'src/app/models/country.const'
import {EventMessageService} from "src/app/services/event-message.service";
import { initFlowbite } from 'flowbite';
import moment from 'moment';
import {components} from "../../../../models/party-catalog";
import { v4 as uuidv4 } from 'uuid';
import {getCountries, getCountryCallingCode, CountryCode} from 'libphonenumber-js'
import {parsePhoneNumber} from 'libphonenumber-js/max'
import {AttachmentServiceService} from "src/app/services/attachment-service.service";
import { NgxFileDropEntry, FileSystemFileEntry, FileSystemDirectoryEntry } from 'ngx-file-drop';
import { environment } from 'src/environments/environment';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { TranslateService } from '@ngx-translate/core';

/** Logo formats accepted, as stated in the logo requirements. */
const ALLOWED_LOGO_TYPES = new Set(['image/svg+xml', 'image/png']);

type OrganizationUpdate = components["schemas"]["Organization_Update"];

@Component({
  selector: 'org-info',
  templateUrl: './org-info.component.html',
  styleUrl: './org-info.component.css'
})
export class OrgInfoComponent implements OnInit, OnDestroy {
  readonly isDataspaceEnabled: boolean = environment.DATA_SPACE_ENABLED;

  loading: boolean = false;
  orders:any[]=[];
  profile:any;
  partyId:any='';
  token:string='';
  email:string='';
  selectedDate:any;
  isReadOnly:boolean=false;
  /**
   * Whether the organization is a provider. This is a property of the organization (not of the
   * user's roles) that onboarding does not store in the party yet, so it is hardcoded for now.
   */
  readonly isProvider: boolean = true;
  savedCountry:string='';
  vatNumber:string='';
  addressMediumId:string|null=null;
  addressForm = new FormGroup({
    city: new FormControl('', [Validators.required, Validators.maxLength(250)]),
    stateOrProvince: new FormControl('', [Validators.required, Validators.maxLength(250)]),
    postCode: new FormControl('', [Validators.required, Validators.maxLength(250)]),
    street: new FormControl('', [Validators.required, Validators.maxLength(1000)]),
  }, { validators: (group: AbstractControl) => this.completeAddressValidator(group) });
  profileForm = new FormGroup({
    name: new FormControl('', [Validators.required]),
    website: new FormControl('', [Validators.required, Validators.pattern(/\S/)]),
    description: new FormControl(''),
    country: new FormControl('', [Validators.required]),
    contractManagementAddress: new FormControl(''),
    contractManagementClientId: new FormControl(''),
    contractManagementScopes: new FormControl(''),
  });
  mediumForm = new FormGroup({
    contactTitle: new FormControl('', [Validators.required, Validators.maxLength(250)]),
    email: new FormControl('', [Validators.required, Validators.email, Validators.pattern('^[a-z0-9._%+-]+@[a-z0-9.-]+\\.[a-z]{2,4}$'), Validators.maxLength(320)]),
    country: new FormControl('', Validators.maxLength(250)),
    city: new FormControl('', Validators.maxLength(250)),
    stateOrProvince: new FormControl('', Validators.maxLength(250)),
    postCode: new FormControl('', Validators.maxLength(250)),
    street: new FormControl('', Validators.maxLength(1000)),
    telephoneNumber: new FormControl(''),
    telephoneType: new FormControl('Mobile')
  });
  contactmediums:any[]=[];
  /** Mediums of an unknown type: not shown in the form and sent back unchanged on save. */
  unclassifiedMediums:any[]=[];
  emailSelected:boolean=true;
  addressSelected:boolean=false;
  phoneSelected:boolean=false;
  prefixes: any[] = phoneNumbers;
  countries: any[] = countries;
  phonePrefix: any = phoneNumbers[0];
  prefixCheck: boolean = false;
  showEditMedium: boolean = false;
  showNewContact: boolean = false;
  newContactType: string = '';
  selectedMedium:any;
  selectedMediumType:any;
  toastVisibility: boolean = false;
  successVisibility: boolean = false;

  errorMessage:any='';
  showError:boolean=false;
  showPreview:boolean=false;
  showEmoji:boolean=false;
  description:string='';
  showImgPreview:boolean=false;
  imgPreview:any='';
  attFileName = new FormControl('', [Validators.required, Validators.pattern('[a-zA-Z0-9 _.-]*')]);
  attImageName = new FormControl('', [Validators.required, Validators.pattern('^https?:\\/\\/.*\\.(?:png|jpg|jpeg|gif|bmp|webp)$')])
  filenameRegex = /^[A-Za-z0-9_.-]+$/;
  MAX_FILE_SIZE: number=environment.MAX_FILE_SIZE;
  readonly logoAccept = Array.from(ALLOWED_LOGO_TYPES).join(',');
  /** Translation key of the error shown under the logo, if any. */
  logoError: string = '';

  selectedCountry: string = ''; // Stores the selected country code

  euCountries = euCountries;

  @ViewChild('imgURL') imgURL!: ElementRef;
  @ViewChild('contactCategory') contactCategory?: ElementRef;

  public files: NgxFileDropEntry[] = [];
  private destroy$ = new Subject<void>();

  constructor(
    private translate: TranslateService,
    private localStorage: LocalStorageService,
    private api: ApiServiceService,
    private cdr: ChangeDetectorRef,
    private accountService: AccountServiceService,
    private eventMessage: EventMessageService,
    private attachmentService: AttachmentServiceService,
  ) {
    this.eventMessage.messages$
    .pipe(takeUntil(this.destroy$))
    .subscribe(ev => {
      if(ev.type === 'ChangedSession') {
        this.initPartyInfo();
      } else if (ev.type === 'OrganizationProfileUpdated' && (ev.value as { partyId: string })?.partyId === this.partyId) {
        this.getProfile();
      }
    })
  }

  ngOnInit() {
    this.loading=true;
    let today = new Date();
    today.setMonth(today.getMonth()-1);
    this.selectedDate = today.toISOString();
    this.initPartyInfo();
    if(this.isReadOnly && this.profileForm.value.description) {
      this.description = this.profileForm.value.description;
    }
    setTimeout(() => {
      initFlowbite();
    }, 500);
  }

  ngOnDestroy(){
    this.destroy$.next();
    this.destroy$.complete();
  }

  get learUrl(): string {
    return environment.LEAR_URL;
  }

  private static readonly ADDRESS_FIELDS = ['city', 'stateOrProvince', 'postCode', 'street'];

  /** The address is mandatory and must be complete; values made only of spaces count as empty. */
  completeAddressValidator(group: AbstractControl) {
    const values = OrgInfoComponent.ADDRESS_FIELDS.map(field => String(group.get(field)?.value ?? '').trim());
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

  /** Whether a required organization field is empty after it was visited. */
  profileFieldMissing(field: string): boolean {
    const control = this.profileForm.get(field);
    return !!control?.touched && String(control?.value ?? '').trim() === '';
  }

  /** The organization needs at least one email contact. */
  get hasEmailContact(): boolean {
    return this.contactmediums.some(medium =>
      this.hasMediumType(medium, 'Email') && String(medium?.characteristic?.emailAddress ?? '').trim() !== '');
  }

  /** Whether the profile update request is in progress. */
  savingProfile: boolean = false;
  /** Logo chosen but not uploaded yet: it is uploaded when the profile is saved. */
  pendingLogo: any = null;

  get canSaveProfile(): boolean {
    return this.profileForm.valid && this.addressForm.valid && this.hasEmailContact;
  }

  get countryLocked(): boolean {
    return this.isReadOnly || !!this.savedCountry;
  }

  /** Medium types are compared without case: onboarding stores e.g. 'email' and 'postalAddress'. */
  hasMediumType(medium: any, type: 'Email' | 'PostalAddress' | 'TelephoneNumber'): boolean {
    return String(medium?.mediumType ?? '').toLowerCase() === type.toLowerCase();
  }

  get countryName(): string {
    const code = this.profileForm.value.country ?? '';
    return this.euCountries.find(item => item.code == code)?.name ?? code;
  }

  get becomeProviderUrl(): string {
    return environment.DOME_REGISTER_LINK || '/providers';
  }

  initPartyInfo(){
    let aux = this.localStorage.getObject('login_items') as LoginInfo;
    if(JSON.stringify(aux) != '{}' && (((aux.expire - moment().unix())-4) > 0)) {
      if (aux.logged_as !== aux.id) {
        let loggedOrg = aux.organizations.find((element: { id: any; }) => element.id == aux.logged_as)
        this.partyId = loggedOrg.partyId;

        // Check if user has orgAdmin role for edit permission
        if(loggedOrg && loggedOrg.roles){
          const orgRoles = loggedOrg.roles.map((role: any) => role.name);
          const hasOrgAdminRole = orgRoles.some((role: any) => role === environment.ORG_ADMIN_ROLE);
          this.isReadOnly = !hasOrgAdminRole;
        }
      } else {
        this.partyId = aux.partyId;
        this.isReadOnly = false;
      }

      this.token=aux.token;
      this.email=aux.email;
      this.profileForm.reset();
      this.getProfile();
    }
    initFlowbite();
  }

  getProfile(){
    this.contactmediums=[];
    this.accountService.getOrgInfo(this.partyId).then(data=> {
      this.profile=data;
      this.loadProfileData(this.profile)
      this.loading=false;
      this.cdr.detectChanges();
    })
    this.cdr.detectChanges();
    initFlowbite();
  }

  updateProfile(){
    if (this.savingProfile) {
      return;
    }
    this.savingProfile = true;
    if (this.pendingLogo) {
      this.attachmentService.uploadFile(this.pendingLogo).subscribe({
        next: data => {
          this.pendingLogo = null;
          this.imgPreview = data.content;
          this.sendProfileUpdate();
        },
        error: error => {
          this.savingProfile = false;
          this.showUploadError(error);
        }
      });
      return;
    }
    this.sendProfileUpdate();
  }

  private showUploadError(error: any){
    console.error('There was an error while uploading!', error);
    if(error?.error?.error){
      this.errorMessage=this.translate.instant('ERRORS._error_prefix', { message: error.error.error });
    } else {
      this.errorMessage=this.translate.instant('PROFILE._file_upload_error');
    }
    if (error?.status === 413) {
      this.errorMessage=this.translate.instant('PROFILE._file_too_large');
    }
    this.showError=true;
    setTimeout(() => {
      this.showError = false;
    }, 3000);
  }

  private sendProfileUpdate(){
    this.syncAddressMedium();
    let mediums = [];
    let chars = [];
    if(this.imgPreview!=''){
      chars.push({
        name: 'logo',
        value: this.imgPreview
      })
    }
    if(this.profileForm.value.description!=''){
      chars.push({
        name: 'description',
        value: this.profileForm.value.description
      })      
    }
    if(this.profileForm.value.website!=''){
      chars.push({
        name: 'website',
        value: this.profileForm.value.website
      })       
    }
    if(this.profileForm.value.country != ''){
      chars.push({
        name: 'country',
        value: this.profileForm.value.country
      })
    }
    const contractManagementAddress = this.profileForm.value.contractManagementAddress?.trim() ?? '';
    const contractManagementClientId = this.profileForm.value.contractManagementClientId?.trim() ?? '';
    const contractManagementScopes = this.parseContractManagementScopes(this.profileForm.value.contractManagementScopes);

    if (this.isDataspaceEnabled && (contractManagementAddress !== '' || contractManagementClientId !== '' || contractManagementScopes.length > 0)) {
      chars.push({
        name: 'contractManagement',
        value: {
          address: contractManagementAddress,
          clientId: contractManagementClientId,
          scope: contractManagementScopes
        }
      })
    }
    chars.push(...(this.profile?.partyCharacteristic ?? []).filter((c: any) => c.name === 'sovereigntyAssessment'));
    for(let i=0; i<this.contactmediums.length; i++){
      if(this.hasMediumType(this.contactmediums[i], 'Email')){
        mediums.push({
          mediumType: 'Email',
          preferred: this.contactmediums[i].preferred,
          characteristic: {
            contactType: this.getMediumContactType(this.contactmediums[i], 'Email'),
            emailAddress: this.contactmediums[i].characteristic.emailAddress
          }
        })
      } else if(this.hasMediumType(this.contactmediums[i], 'PostalAddress')){
        mediums.push({
          mediumType: this.contactmediums[i].mediumType,
          preferred: this.contactmediums[i].preferred,
          characteristic: {
            contactType: this.getMediumContactType(this.contactmediums[i], 'PostalAddress'),
            city: this.contactmediums[i].characteristic.city,
            country: this.contactmediums[i].characteristic.country,
            postCode: this.contactmediums[i].characteristic.postCode,
            stateOrProvince: this.contactmediums[i].characteristic.stateOrProvince,
            street1: this.contactmediums[i].characteristic.street1
          }
        })
      } else if(this.hasMediumType(this.contactmediums[i], 'TelephoneNumber')){
        mediums.push({
          mediumType: this.contactmediums[i].mediumType,
          preferred: this.contactmediums[i].preferred,
          characteristic: {
            contactType: this.getMediumContactType(this.contactmediums[i], 'Phone'),
            phoneNumber: this.contactmediums[i].characteristic.phoneNumber
          }
        })          
      }
    }
    
    mediums.push(...this.unclassifiedMediums);

    let profile = {
      "tradingName": this.profileForm.value.name,
      "contactMedium": mediums,
      "partyCharacteristic": chars
    }
    this.savingProfile = true;
    this.accountService.updateOrgInfo(this.partyId,profile).subscribe({
      next: data => {
        this.savingProfile = false;
        this.profileForm.reset();
        this.getProfile();
        this.successVisibility = true;
        setTimeout(() => {
          this.successVisibility = false;
        }, 2000); 
        this.mediumForm.reset();      
      },
      error: error => {
          this.savingProfile = false;
          console.error('There was an error while updating!', error);
          if(error.error.error){
            this.errorMessage=this.translate.instant('ERRORS._error_prefix', { message: error.error.error });
          } else {
            this.errorMessage=this.translate.instant('PROFILE._update_error');
          }
          this.showError=true;
          setTimeout(() => {
            this.showError = false;
          }, 3000);
      }
    });
  }

  loadProfileData(profile:any){
    this.pendingLogo = null;
    this.profileForm.controls['name'].setValue(profile.tradingName);
    const identifier = (profile.externalReference ?? []).find((ref: any) =>
      typeof ref?.externalReferenceType === 'string' &&
      ref.externalReferenceType.toLowerCase() === 'idm_id');
    this.vatNumber = (identifier?.name ?? '').replace(/^did:elsi:/, '');
    this.unclassifiedMediums = [];
    if(profile.contactMedium){
      for(let i=0; i<this.profile.contactMedium.length; i++){
        if(this.hasMediumType(profile.contactMedium[i], 'Email')){
          this.contactmediums.push({
            id: uuidv4(),
            mediumType: 'Email',
            preferred: profile.contactMedium[i].preferred,
            characteristic: {
              contactType: profile.contactMedium[i].characteristic?.contactType,
              emailAddress: profile.contactMedium[i].characteristic.emailAddress
            }
          })
        } else if(this.hasMediumType(profile.contactMedium[i], 'PostalAddress')){
          this.contactmediums.push({
            id: uuidv4(),
            mediumType: profile.contactMedium[i].mediumType,
            preferred: profile.contactMedium[i].preferred,
            characteristic: {
              contactType: profile.contactMedium[i].characteristic?.contactType,
              city: profile.contactMedium[i].characteristic.city,
              country: profile.contactMedium[i].characteristic.country,
              postCode: profile.contactMedium[i].characteristic.postCode,
              stateOrProvince: profile.contactMedium[i].characteristic.stateOrProvince,
              street1: profile.contactMedium[i].characteristic.street1
            }
          })
        } else if(this.hasMediumType(profile.contactMedium[i], 'TelephoneNumber')){
          this.contactmediums.push({
            id: uuidv4(),
            mediumType: profile.contactMedium[i].mediumType,
            preferred: profile.contactMedium[i].preferred,
            characteristic: {
              contactType: profile.contactMedium[i].characteristic.contactType,
              phoneNumber: profile.contactMedium[i].characteristic.phoneNumber
            }
          })
        } else {
          this.unclassifiedMediums.push(profile.contactMedium[i]);
        }
      }
    }
    this.loadAddressForm();
    this.savedCountry='';
    if(profile.partyCharacteristic){
      for(let i=0;i<profile.partyCharacteristic.length;i++){
        if(profile.partyCharacteristic[i].name == 'logo'){
          this.imgPreview=profile.partyCharacteristic[i].value
          this.showImgPreview=true;
        } else if(profile.partyCharacteristic[i].name=='description') {
          this.profileForm.controls['description'].setValue(profile.partyCharacteristic[i].value);
          this.description=profile.partyCharacteristic[i].value;
        }else if(profile.partyCharacteristic[i].name=='website') {
          this.profileForm.controls['website'].setValue(profile.partyCharacteristic[i].value);
        } else if(profile.partyCharacteristic[i].name=='country') {
          this.profileForm.controls['country'].setValue(profile.partyCharacteristic[i].value);
          this.savedCountry=profile.partyCharacteristic[i].value ?? '';
        } else if(profile.partyCharacteristic[i].name=='contractManagement') {
          const contractManagement = profile.partyCharacteristic[i].value ?? {};
          this.profileForm.controls['contractManagementAddress'].setValue(contractManagement.address ?? '');
          this.profileForm.controls['contractManagementClientId'].setValue(contractManagement.clientId ?? '');
          this.profileForm.controls['contractManagementScopes'].setValue(this.formatContractManagementScopes(contractManagement.scope));
        }
      }
    }
  }

  loadAddressForm(){
    const medium = this.contactmediums.find(item => this.hasMediumType(item, 'PostalAddress'));
    this.addressMediumId = medium ? medium.id : null;
    this.addressForm.reset({
      city: medium?.characteristic?.city ?? '',
      stateOrProvince: medium?.characteristic?.stateOrProvince ?? '',
      postCode: medium?.characteristic?.postCode ?? '',
      street: medium?.characteristic?.street1 ?? ''
    });
  }

  syncAddressMedium(){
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
        characteristic: {
          contactType: 'PostalAddress',
          city,
          country,
          postCode,
          stateOrProvince,
          street1
        }
      });
      this.addressMediumId = id;
    }
  }

  private parseContractManagementScopes(scopes: string | null | undefined): string[] {
    if (!scopes) {
      return [];
    }

    return scopes
      .split(',')
      .map(scope => scope.trim())
      .filter(scope => scope.length > 0);
  }

  private formatContractManagementScopes(scopes: unknown): string {
    if (Array.isArray(scopes)) {
      return scopes
        .filter(scope => typeof scope === 'string')
        .join(', ');
    }

    if (typeof scopes === 'string') {
      return scopes;
    }

    return '';
  }

  get contactCards(): any[] {
    return this.contactmediums.filter(medium => !this.hasMediumType(medium, 'PostalAddress'));
  }

  getMediumContactType(medium: any, fallback: string = ''): string {
    const contactType = medium?.characteristic?.contactType;

    if (typeof contactType === 'string' && contactType.trim() !== '') {
      return contactType.trim();
    }

    return fallback;
  }

  private getContactTitle(defaultTitle: string): string {
    const contactTitle = this.mediumForm.value.contactTitle;

    if (typeof contactTitle === 'string' && contactTitle.trim() !== '') {
      return contactTitle.trim();
    }

    return defaultTitle;
  }

  saveMedium(){
    if(this.phoneSelected){
        try{
            const phoneNumber = parsePhoneNumber(this.phonePrefix.code + this.mediumForm.value.telephoneNumber);
            if (phoneNumber) {
            if (!phoneNumber.isValid()) {
                this.mediumForm.controls['telephoneNumber'].setErrors({'invalidPhoneNumber': true});
                this.toastVisibility = true;
                setTimeout(() => {
                this.toastVisibility = false
                }, 2000);
                return;
            } else {
                this.mediumForm.controls['telephoneNumber'].setErrors(null);
                this.toastVisibility = false;
            }
            }
        }catch (e : any){
            this.mediumForm.controls['telephoneNumber'].setErrors({'invalidPhoneNumber': true});
            this.toastVisibility = true;
            setTimeout(() => {
            this.toastVisibility = false
            }, 2000);
            return;
        }
    }

    if (this.mediumForm.invalid) {
      this.toastVisibility = true;
      setTimeout(() => {
        this.toastVisibility = false
      }, 2000);
      return;
    } else {
      if(this.emailSelected){
        this.contactmediums.push({
          id: uuidv4(),
          mediumType: 'Email',
          preferred: false,
          characteristic: {
            contactType: this.getContactTitle('Email'),
            emailAddress: this.mediumForm.value.email
          }
        })
      } else if(this.addressSelected){
        this.contactmediums.push({
          id: uuidv4(),
          mediumType: 'PostalAddress',
          preferred: false,
          characteristic: {
            contactType: this.getContactTitle('PostalAddress'),
            city: this.mediumForm.value.city,
            country: this.mediumForm.value.country,
            postCode: this.mediumForm.value.postCode,
            stateOrProvince: this.mediumForm.value.stateOrProvince,
            street1: this.mediumForm.value.street
          }
        })
      } else {
        this.contactmediums.push({
          id: uuidv4(),
          mediumType: 'TelephoneNumber',
          preferred: false,
          characteristic: {
            contactType: this.getContactTitle('Phone'),
            phoneNumber: this.phonePrefix.code + this.mediumForm.value.telephoneNumber
          }
        })
      }
    }
    this.mediumForm.reset();
    this.closeNewContact();
    if (!this.addressMediumId && this.addressForm.pristine) {
      this.loadAddressForm();
    }
  }

  openNewContact(){
    if (!this.showNewContact) {
      this.resetContactType();
      this.showNewContact = true;
    }
    setTimeout(() => this.contactCategory?.nativeElement.focus());
  }

  closeNewContact(){
    this.showNewContact = false;
    this.resetContactType();
  }

  selectContactType(event: any){
    const contactTitle = this.mediumForm.value.contactTitle ?? '';
    this.onTypeChange(event);
    this.newContactType = event.target.value;
    this.mediumForm.controls['contactTitle'].setValue(contactTitle);
  }

  private resetContactType(){
    this.newContactType = '';
    this.prefixCheck = false;
    this.onTypeChange({ target: { value: 'email' } });
  }

  removeMedium(medium:any){
    const index = this.contactmediums.findIndex(item => item.id === medium.id);
    if (index !== -1) {
      this.contactmediums.splice(index, 1);
    }
    if (medium.id === this.addressMediumId) {
      this.loadAddressForm();
    }
  }

  editMedium(){

    const index = this.contactmediums.findIndex(item => item.id === this.selectedMedium.id);
      if (index !== -1) {
        if (this.mediumForm.get('contactTitle')?.invalid) {
          this.toastVisibility = true;
          setTimeout(() => {
            this.toastVisibility = false
          }, 2000);
          return;
        }
        if(this.hasMediumType(this.selectedMedium, 'Email')){
          if (this.mediumForm.get('email')?.invalid) {
            this.toastVisibility = true;
            setTimeout(() => {
              this.toastVisibility = false
            }, 2000);
            return;
          }
          this.contactmediums[index]={
            id: this.contactmediums[index].id,
            mediumType: 'Email',
            preferred: this.contactmediums[index].preferred,
            characteristic: {
              contactType: this.getContactTitle('Email'),
              emailAddress: this.mediumForm.value.email
            }
          }
        } else if(this.hasMediumType(this.selectedMedium, 'PostalAddress')){
          let fieldsToCheck = ['country', 'city', 'stateOrProvince', 'street'];

          fieldsToCheck.forEach(fieldName => {
            const control = this.mediumForm.get(fieldName);
            if (control?.invalid) {
              this.toastVisibility = true;
              setTimeout(() => {
                this.toastVisibility = false
              }, 2000);
              return;
            }
          });
          this.contactmediums[index]={
            id: this.contactmediums[index].id,
            mediumType: 'PostalAddress',
            preferred: this.contactmediums[index].preferred,
            characteristic: {
              contactType: this.getContactTitle('PostalAddress'),
              city: this.mediumForm.value.city,
              country: this.mediumForm.value.country,
              postCode: this.mediumForm.value.postCode,
              stateOrProvince: this.mediumForm.value.stateOrProvince,
              street1: this.mediumForm.value.street
            }
          }
        } else {
            try{
                const phoneNumber = parsePhoneNumber(this.phonePrefix.code + this.mediumForm.value.telephoneNumber);
                if (phoneNumber) {
                  if (!phoneNumber.isValid()) {
                    this.mediumForm.controls['telephoneNumber'].setErrors({'invalidPhoneNumber': true});
                    this.toastVisibility = true;
                    setTimeout(() => {
                      this.toastVisibility = false
                    }, 2000);
                    return;
                  } else {
                    this.mediumForm.controls['telephoneNumber'].setErrors(null);
                    this.toastVisibility = false;
                  }
                }
            }
            catch(error){
                this.mediumForm.controls['telephoneNumber'].setErrors({'invalidPhoneNumber': true});
                    this.toastVisibility = true;
                    setTimeout(() => {
                      this.toastVisibility = false
                    }, 2000);
                    return;
            }
          this.contactmediums[index]={
            id: this.contactmediums[index].id,
            mediumType: 'TelephoneNumber',
            preferred: this.contactmediums[index].preferred,
            characteristic: {
              contactType: this.getContactTitle('Phone'),
              phoneNumber: this.phonePrefix.code + this.mediumForm.value.telephoneNumber
            }
          }
        }
        this.mediumForm.reset();
        this.showEditMedium=false;
        if (this.selectedMedium.id === this.addressMediumId) {
          this.loadAddressForm();
        }
      }
  }

  showEdit(medium:any){
    this.selectedMedium=medium;
    this.mediumForm.controls['contactTitle'].setValue(this.getMediumContactType(this.selectedMedium));
    if(this.hasMediumType(this.selectedMedium, 'Email')){
      this.selectedMediumType='email';
      this.mediumForm.controls['email'].setValue(this.selectedMedium.characteristic.emailAddress);
    } else if(this.hasMediumType(this.selectedMedium, 'PostalAddress')){
      this.selectedMediumType='address';
      this.mediumForm.controls['country'].setValue(this.selectedMedium.characteristic.country);
      this.mediumForm.controls['city'].setValue(this.selectedMedium.characteristic.city);
      this.mediumForm.controls['stateOrProvince'].setValue(this.selectedMedium.characteristic.stateOrProvince);
      this.mediumForm.controls['postCode'].setValue(this.selectedMedium.characteristic.postCode);
      this.mediumForm.controls['street'].setValue(this.selectedMedium.characteristic.street1);
    } else {
      this.selectedMediumType='phone';
      const phoneNumber = parsePhoneNumber(this.selectedMedium.characteristic.phoneNumber)
      if (phoneNumber) {
        let pref = this.prefixes.filter(item => item.code === '+' + phoneNumber.countryCallingCode);
        if (pref.length > 0) {
          this.phonePrefix = pref[0];
        }
        this.mediumForm.controls['telephoneNumber'].setValue(phoneNumber.nationalNumber);
      }
      this.mediumForm.controls['telephoneType'].setValue(this.selectedMedium.characteristic.contactType);     
    }
    this.showEditMedium=true;
  }

  selectPrefix(pref:any) {
    this.prefixCheck = false;
    this.phonePrefix = pref;
  }

  onTypeChange(event: any) {
    this.mediumForm.reset();
    if(event.target.value=='email'){
      this.emailSelected=true;
      this.addressSelected=false;
      this.phoneSelected=false;
      this.mediumForm.get('country')?.clearValidators();
      this.mediumForm.get('country')?.setValue('');
      this.mediumForm.get('city')?.clearValidators();
      this.mediumForm.get('city')?.setValue('');
      this.mediumForm.get('stateOrProvince')?.clearValidators();
      this.mediumForm.get('stateOrProvince')?.setValue('');
      this.mediumForm.get('postCode')?.clearValidators();
      this.mediumForm.get('postCode')?.setValue('');
      this.mediumForm.get('stateOrProvince')?.setValue('');
      this.mediumForm.get('street')?.clearValidators();
      this.mediumForm.get('street')?.setValue('');
      this.mediumForm.get('telephoneNumber')?.clearValidators();
      this.mediumForm.get('telephoneNumber')?.setValue('');
      this.mediumForm.get('email')?.setValidators([Validators.required,Validators.email, Validators.pattern('^[a-z0-9._%+-]+@[a-z0-9.-]+\\.[a-z]{2,4}$')]);
      this.mediumForm.get('email')?.markAsUntouched();
      this.mediumForm.get('email')?.setValue('');
      this.cdr.detectChanges();
    }else if (event.target.value=='address'){
      this.emailSelected=false;
      this.addressSelected=true;
      this.phoneSelected=false;
      this.mediumForm.get('telephoneNumber')?.clearValidators();
      this.mediumForm.get('telephoneNumber')?.setValue('');
      this.mediumForm.get('email')?.clearValidators();
      this.mediumForm.get('email')?.setValue('');
      this.mediumForm.get('country')?.setValidators([Validators.required]);
      this.mediumForm.get('country')?.markAsUntouched();
      this.mediumForm.get('country')?.setValue('');
      this.mediumForm.get('city')?.setValidators([Validators.required]);
      this.mediumForm.get('city')?.markAsUntouched();
      this.mediumForm.get('city')?.setValue('');
      this.mediumForm.get('stateOrProvince')?.setValidators([Validators.required]);
      this.mediumForm.get('stateOrProvince')?.markAsUntouched();
      this.mediumForm.get('stateOrProvince')?.setValue('');
      this.mediumForm.get('postCode')?.setValidators([Validators.required]);
      this.mediumForm.get('postCode')?.markAsUntouched();
      this.mediumForm.get('postCode')?.setValue('');
      this.mediumForm.get('street')?.setValidators([Validators.required]);
      this.mediumForm.get('street')?.markAsUntouched();
      this.mediumForm.get('street')?.setValue('');
      this.cdr.detectChanges();
    }else{
      this.emailSelected=false;
      this.addressSelected=false;
      this.phoneSelected=true;
      this.mediumForm.get('country')?.clearValidators();
      this.mediumForm.get('country')?.setValue('');
      this.mediumForm.get('city')?.clearValidators();
      this.mediumForm.get('city')?.setValue('');
      this.mediumForm.get('stateOrProvince')?.clearValidators();
      this.mediumForm.get('stateOrProvince')?.setValue('');
      this.mediumForm.get('postCode')?.clearValidators();
      this.mediumForm.get('postCode')?.setValue('');
      this.mediumForm.get('street')?.clearValidators();
      this.mediumForm.get('street')?.setValue('');
      this.mediumForm.get('email')?.clearValidators();
      this.mediumForm.get('email')?.setValue('');
      this.mediumForm.get('telephoneNumber')?.setValidators([Validators.required]);
      this.mediumForm.get('telephoneNumber')?.markAsUntouched();
      this.mediumForm.get('telephoneNumber')?.setValue('');
      this.cdr.detectChanges();
    }

  }
  showMedium(){
  }

  printActiveValidators(controlName: string) {
    const control = this.mediumForm.get(controlName);
    if (!control || !control.validator) {
      return;
    }
  
    const validatorFn = control.validator({} as AbstractControl);
    if (!validatorFn) {
      return;
    }
  
  }

  printAllActiveValidators() {
    Object.keys(this.mediumForm.controls).forEach(controlName => {
      this.printActiveValidators(controlName);
    });
  }
  


  public dropped(files: NgxFileDropEntry[],sel:any) {
    this.files = files;
    for (const droppedFile of files) {
 
      // Is it a file?
      if (droppedFile.fileEntry.isFile) {
        const fileEntry = droppedFile.fileEntry as FileSystemFileEntry;
        fileEntry.file((file: File) => {

          if (file && sel == 'img') {
            this.logoError = ALLOWED_LOGO_TYPES.has(file.type) ? '' : 'PROFILE._logo_invalid_type';
            if (this.logoError) {
              this.cdr.detectChanges();
              return;
            }
          }
          if (file) {
            const reader = new FileReader();
            reader.onload = (e: any) => {
              if (sel == 'img') {
                // Like the product spec image: the content must decode as an image, whatever its extension.
                this.decodeImage(e.target.result).then(() => upload(e), () => {
                  this.logoError = 'PROFILE._logo_invalid_type';
                  this.cdr.detectChanges();
                });
              } else {
                upload(e);
              }
            };
            const upload = (e: any) => {
              const base64String: string = e.target.result.split(',')[1];
              let fileBody = {
                content: {
                  name: 'orglogo'+this.sanitizeFilename(file.name),
                  data: base64String
                },
                contentType: file.type,
                isPublic: true
              }
              if(!this.isValidFilename(fileBody.content.name)){
                this.errorMessage=this.translate.instant('PROFILE._file_name_invalid');
                console.error('There was an error while uploading file!');
                this.showError=true;
                setTimeout(() => {
                  this.showError = false;
                }, 3000);
                return;
              }
              //IF FILES ARE HIGHER THAN 3MB THROW AN ERROR
              if(file.size>this.MAX_FILE_SIZE){
                this.errorMessage=this.translate.instant('PROFILE._file_too_large');
                console.error('There was an error while uploading file!');
                this.showError=true;
                setTimeout(() => {
                  this.showError = false;
                }, 3000);
                return;
              }
              if(sel=='img'){
                // The logo is only previewed here; it is uploaded when the profile is saved.
                this.pendingLogo = fileBody;
                this.imgPreview = e.target.result;
                this.showImgPreview = true;
                this.cdr.detectChanges();
                return;
              }
              this.attachmentService.uploadFile(fileBody).subscribe({
                next: data => {
                    if(sel=='img'){
                      if(file.type.startsWith("image")){
                        this.showImgPreview=true;
                        this.imgPreview=data.content;
                      } else {
                        this.errorMessage=this.translate.instant('PROFILE._invalid_image');
                        this.showError=true;
                        setTimeout(() => {
                          this.showError = false;
                        }, 3000);
                      }
                    }
                    this.cdr.detectChanges();
                },
                error: error => {
                    console.error('There was an error while uploading!', error);
                    if(error.error.error){
                      this.errorMessage=this.translate.instant('ERRORS._error_prefix', { message: error.error.error });
                    } else {
                      this.errorMessage=this.translate.instant('PROFILE._file_upload_error');
                    }
                    if (error.status === 413) {
                      this.errorMessage=this.translate.instant('PROFILE._file_too_large');
                    }
                    this.showError=true;
                    setTimeout(() => {
                      this.showError = false;
                    }, 3000);
                }
              });
            };
            reader.readAsDataURL(file);
          }
 
        });
      } else {
        // It was a directory (empty directories are added, otherwise only files)
        const fileEntry = droppedFile.fileEntry as FileSystemDirectoryEntry;
      }
    }
  }

  /** Resolves when the data URL decodes as an image with a size, rejects otherwise. */
  decodeImage(dataUrl: unknown): Promise<void> {
    if (typeof dataUrl !== 'string') {
      return Promise.reject();
    }
    const image = new Image();
    image.src = dataUrl;
    return image.decode().then(() => {
      if (image.naturalWidth <= 0 || image.naturalHeight <= 0) {
        throw new Error('Invalid image');
      }
    });
  }

  isValidFilename(filename: string): boolean {
    return this.filenameRegex.test(filename);
  }

  sanitizeFilename(filename: string): string {
    return filename.normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9_.-]+/g, '_');
  }
 
  public fileOver(event: any){
  }
 
  public fileLeave(event: any){
  }

  saveImgFromURL(){
    this.showImgPreview=true;
    this.imgPreview=this.imgURL.nativeElement.value;
    this.attImageName.reset();
    this.cdr.detectChanges();
  }

  removeImg(){    
    this.pendingLogo=null;
    this.showImgPreview=false;
    this.imgPreview='';
    this.cdr.detectChanges();
  }

    //Markdown actions:
    addBold() {
      const currentText = this.profileForm.value.description;
      this.profileForm.patchValue({
        description: currentText + ' **bold text** '
      });  
    }
  
    addItalic() {
      const currentText = this.profileForm.value.description;
      this.profileForm.patchValue({
        description: currentText + ' _italicized text_ '
      });
    }
  
    addList(){
      const currentText = this.profileForm.value.description;
      this.profileForm.patchValue({
        description: currentText + '\n- First item\n- Second item'
      });
    }
  
    addOrderedList(){
      const currentText = this.profileForm.value.description;
      this.profileForm.patchValue({
        description: currentText + '\n1. First item\n2. Second item'
      });
    }
  
    addCode(){
      const currentText = this.profileForm.value.description;
      this.profileForm.patchValue({
        description: currentText + '\n`code`'
      });
    }
  
    addCodeBlock(){
      const currentText = this.profileForm.value.description;
      this.profileForm.patchValue({
        description: currentText + '\n```\ncode\n```'
      });
    }
  
    addBlockquote(){
      const currentText = this.profileForm.value.description;
      this.profileForm.patchValue({
        description: currentText + '\n> blockquote'
      });   
    }
  
    addLink(){
      const currentText = this.profileForm.value.description;
      this.profileForm.patchValue({
        description: currentText + ' [title](https://www.example.com) '
      }); 
    } 
  
    addTable(){
      const currentText = this.profileForm.value.description;
      this.profileForm.patchValue({
        description: currentText + '\n| Syntax | Description |\n| ----------- | ----------- |\n| Header | Title |\n| Paragraph | Text |'
      });
    }
  
    addEmoji(event:any){
      this.showEmoji=false;
      const currentText = this.profileForm.value.description;
      this.profileForm.patchValue({
        description: currentText + event.emoji.native
      });
    }
  
    togglePreview(){
      if(this.profileForm.value.description){
        this.description=this.profileForm.value.description;
      } else {
        this.description=''
      }
    }

    hasLongWord(str: string | undefined, threshold = 20) {
      if(str){
        return str.split(/\s+/).some(word => word.length > threshold);
      } else {
        return false
      }   
    }

}
