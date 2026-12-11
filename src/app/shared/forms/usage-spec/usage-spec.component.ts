import {Component, Input, OnInit, OnDestroy, OnChanges, SimpleChanges, DoCheck} from '@angular/core';
import {AbstractControl, FormBuilder, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, Validators} from "@angular/forms";
import {TranslateModule, TranslateService} from "@ngx-translate/core";
import {NgClass} from "@angular/common";
import { catchError, map, Observable, of, switchMap, timer } from 'rxjs';
import {EventMessageService} from "src/app/services/event-message.service";
import { UsageSpecGeneralInfoComponent } from './usage-spec-general-info/usage-spec-general-info.component'
import { UsageSpecMetricsComponent } from './usage-spec-metrics/usage-spec-metrics.component'
import { UsageServiceService } from 'src/app/services/usage-service.service'
import { v4 as uuidv4 } from 'uuid';
import { environment } from 'src/environments/environment';
import {Subject} from "rxjs";
import { takeUntil } from 'rxjs/operators';
import { noWhitespaceValidator } from 'src/app/validators/validators';
import { formatApiErrorMessage } from 'src/app/shared/error-message/api-error-message';

function metricsValidator(control: AbstractControl): ValidationErrors | null {
  if (!Array.isArray(control.value) || control.value.length === 0) {
    return { metricsRequired: true };
  }
  const names = control.value.map(metric => String(metric?.name ?? '').trim().toLowerCase());
  return new Set(names).size !== names.length ? { duplicateMetricNames: true } : null;
}

@Component({
  selector: 'usage-spec-form',
  standalone: true,
  imports: [
    UsageSpecGeneralInfoComponent,
    UsageSpecMetricsComponent,
    TranslateModule,
    ReactiveFormsModule,
    NgClass
  ],
  templateUrl: './usage-spec.component.html',
  styleUrl: './usage-spec.component.css'
})
export class UsageSpecComponent implements OnInit, OnDestroy, OnChanges, DoCheck {

  @Input() formType: 'create' | 'update' = 'create';
  @Input() usageSpec: any = {};
  @Input() partyId: any;

  usageSpecForm: FormGroup;
  currentStep = 0;
  highestStep = 0;
  readonly steps = ['USAGE_SPECS._general_info', 'USAGE_SPECS._metrics'];
  loadingData: boolean = false;
  loading: boolean = false;

  errorMessage: string = '';
  showError: boolean = false;
  showLeaveModal: boolean = false;
  showSuccessModal: boolean = false;
  /** ID of the spec created in this session. */
  createdSpecId: string | null = null;
  /** Server version of the spec after the last save in this session. */
  private savedSpec: any = null;
  /** Body sent in the last successful save, to skip saves without changes. */
  private lastSavedBody: string | null = null;
  private destroy$ = new Subject<void>();

  constructor(private eventMessage: EventMessageService,
              private fb: FormBuilder,
              private usageSpecService: UsageServiceService,
              private translate: TranslateService) {

    this.usageSpecForm = this.fb.group({
      generalInfo: this.fb.group({
        name: new FormControl('', {
          validators: [Validators.required, Validators.maxLength(100), noWhitespaceValidator],
          asyncValidators: [control => this.validateUsageSpecName(control)]
        }),
        description: new FormControl('', Validators.maxLength(100000))
      }),
      metrics: new FormControl([], [metricsValidator])
    });

    this.eventMessage.messages$
      .pipe(takeUntil(this.destroy$))
      .subscribe(message => {
        if (message.type === 'LeaveUsageSpecEditorRequest') {
          this.onBackClick();
        }
      });
  }

  get isEditMode(): boolean {
    return this.formType === 'update';
  }

  /** ID of the stored spec: the one being edited, or the one created here. */
  get specId(): string | null {
    return this.createdSpecId || (this.isEditMode ? this.usageSpec?.id : null) || null;
  }

  get isPersisted(): boolean {
    return !!this.specId;
  }

  ngOnInit(): void {
    if (this.isEditMode && this.usageSpec) {
      this.loadUsageSpecData();
      this.highestStep = this.steps.length - 1;
      this.lastSavedBody = this.serializeSaveBody();
    }
  }

  ngDoCheck(): void {
    document.body.style.overflow = (this.showSuccessModal || this.showLeaveModal) ? 'hidden' : '';
  }

  ngOnDestroy() {
    document.body.style.overflow = '';
    this.destroy$.next();
    this.destroy$.complete();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['partyId'] || changes['usageSpec'] || changes['formType']) {
      this.usageSpecForm.get('generalInfo.name')?.updateValueAndValidity();
    }
  }

  private validateUsageSpecName(control: AbstractControl): Observable<ValidationErrors | null> {
    if (!this.partyId) return of({ nameCheckFailed: true });

    const name = control.value.trim();
    const partyId = this.partyId;
    const currentSpecId = this.isEditMode ? this.usageSpec?.id : undefined;

    // Angular marks the control PENDING immediately and unsubscribes on each edit,
    // cancelling both the debounce and any requests for the previous name.
    return timer(500).pipe(
      switchMap(() => this.usageSpecService.isUsageSpecNameTaken(name, partyId, currentSpecId)),
      map(taken => taken ? { nonUniqueName: true } : null),
      catchError(() => of({ nameCheckFailed: true })),
      takeUntil(this.destroy$)
    );
  }

  loadUsageSpecData(){
    if(this.usageSpec){
      const metrics = (this.usageSpec.specCharacteristic || []).map((item: any) => ({
        ...item,
        id: uuidv4()
      }));
      this.usageSpecForm.patchValue({
        generalInfo: {
          name: this.usageSpec.name,
          description: this.usageSpec.description || ''
        },
        metrics: metrics
      });
    }
  }

  // ---------------------------------------------------------------------
  // Steps
  // ---------------------------------------------------------------------

  goToStep(index: number) {
    if (this.loading || index < 0 || index >= this.steps.length) return;
    if (index > this.currentStep
      && (!this.validateCurrentStep() || !this.usageSpecForm.get('generalInfo')?.valid)) {
      return;
    }
    this.currentStep = index;
    this.highestStep = Math.max(this.highestStep, index);
  }

  validateCurrentStep(): boolean {
    switch (this.currentStep) {
      case 0: // General Info
        return this.usageSpecForm.get('generalInfo')?.valid || false;
      case 1: // Metrics
        return this.usageSpecForm.get('metrics')?.valid || false;
      default:
        return true;
    }
  }

  canNavigate(index: number) {
    if (index === this.currentStep || index === 0) return true;
    if (index <= this.highestStep) return true;
    // In create mode the stepper only goes back to steps already reached;
    // new steps are reached with the Continue button.
    if (!this.isEditMode) return false;
    return this.usageSpecForm.get('generalInfo')?.valid || false;
  }

  handleStepClick(index: number): void {
    // The stepper only navigates; data is saved only with the Save buttons.
    if (this.loading || !this.canNavigate(index)) return;
    this.goToStep(index);
  }

  // ---------------------------------------------------------------------
  // Saving
  //
  // Both steps are mandatory, so a new spec is only stored with the final
  // save (POST, lifecycleStatus Active). A stored spec is PATCHed on every
  // save, sending only the fields this form edits.
  // ---------------------------------------------------------------------

  canSave(): boolean {
    return !this.loading && this.usageSpecForm.valid;
  }

  /** Whether "Continue" on the current step stores data. */
  stepRequiresSave(): boolean {
    return this.isPersisted && !this.usageSpecForm.get('metrics')?.invalid;
  }

  saveAndContinue(): void {
    if (this.loading) return;
    const next = this.currentStep + 1;
    if (!this.validateCurrentStep()) {
      this.usageSpecForm.markAllAsTouched();
      return;
    }
    if (!this.stepRequiresSave()) {
      this.goToStep(next);
      return;
    }
    this.saveSpec(() => this.goToStep(next));
  }

  /** Saves the last step and asks whether to validate the spec now. */
  submitForm() {
    this.saveSpec(() => {
      if (this.lifecycleStatus === 'Active') {
        this.showSuccessModal = true;
      } else {
        this.closeEditor('USAGE_SPECS._update_success');
      }
    });
  }

  /** "Later" in the saved modal: the spec is already stored. */
  finishAsDraft(): void {
    this.closeEditor(this.isEditMode ? 'USAGE_SPECS._update_success' : 'USAGE_SPECS._draft_saved');
  }

  validateSpec(): void {
    const specId = this.specId;
    if (this.loading) return;
    if (!specId) {
      this.finishAsDraft();
      return;
    }
    this.loading = true;
    this.usageSpecService.updateUsageSpec({ lifecycleStatus: 'Launched' }, specId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.eventMessage.emitProviderStatsTransition({
            entity: 'usageSpecification',
            previousLifecycleStatus: 'Active',
            nextLifecycleStatus: 'Launched'
          });
          this.closeEditor('USAGE_SPECS._validate_success');
        },
        error: (error: any) => this.onSaveError(error, 'USAGE_SPECS._validate_error')
      });
  }

  private saveSpec(onSaved: () => void): void {
    if (this.loading) return;
    if (!this.usageSpecForm.valid) {
      this.usageSpecForm.markAllAsTouched();
      return;
    }
    if (this.isPersisted && this.serializeSaveBody() === this.lastSavedBody) {
      onSaved();
      return;
    }

    const isNew = !this.isPersisted;
    const request$ = isNew
      ? this.usageSpecService.postUsageSpec(this.buildCreateBody())
      : this.usageSpecService.updateUsageSpec(this.buildPatchBody(), this.specId as string);
    this.loading = true;
    request$.pipe(takeUntil(this.destroy$)).subscribe({
      next: (saved: any) => {
        this.onSpecSaved(saved, isNew);
        onSaved();
      },
      error: (error: any) => this.onSaveError(error, isNew ? 'USAGE_SPECS._create_error' : 'USAGE_SPECS._update_error')
    });
  }

  private onSpecSaved(saved: any, isNew: boolean): void {
    this.loading = false;
    if (saved?.id) {
      this.createdSpecId = saved.id;
      this.savedSpec = saved;
    }
    this.lastSavedBody = this.serializeSaveBody();
    if (isNew) {
      this.eventMessage.emitProviderStatsTransition({
        entity: 'usageSpecification',
        previousLifecycleStatus: null,
        nextLifecycleStatus: 'Active'
      });
    }
  }

  private onSaveError(error: any, fallbackKey: string): void {
    console.error('There was an error while saving the usage spec!', error);
    this.loading = false;
    this.errorMessage = formatApiErrorMessage(this.translate, fallbackKey, error);
    this.showError = true;
    setTimeout(() => { this.showError = false; }, 3000);
  }

  private buildCreateBody(): any {
    return {
      ...this.buildPatchBody(),
      lifecycleStatus: 'Active',
      relatedParty: [
        {
          id: this.partyId,
          href: this.partyId,
          role: environment.SELLER_ROLE
        }
      ]
    };
  }

  /**
   * The PATCH body lists the fields this form edits. It never carries id,
   * href, lastUpdate, relatedParty or lifecycleStatus.
   */
  private buildPatchBody(): any {
    const generalInfo = this.usageSpecForm.get('generalInfo')!.value;
    return {
      name: String(generalInfo.name ?? '').trim(),
      description: generalInfo.description || '',
      specCharacteristic: this.metricsForPayload()
    };
  }

  private serializeSaveBody(): string | null {
    try {
      return JSON.stringify(this.isPersisted ? this.buildPatchBody() : this.buildCreateBody());
    } catch {
      return null;
    }
  }

  private metricsForPayload(): any[] {
    // Preserve existing names: usage prices reference their exact stored value.
    return (this.usageSpecForm.get('metrics')!.value || []).map(({ id, ...metric }: any) => metric);
  }

  private get lifecycleStatus(): string {
    return this.savedSpec?.lifecycleStatus
      || (this.isEditMode ? this.usageSpec?.lifecycleStatus : null)
      || 'Active';
  }

  private closeEditor(messageKey: string): void {
    this.loading = false;
    this.showSuccessModal = false;
    this.eventMessage.emitSpecCreated(this.translate.instant(messageKey));
    this.goBack();
  }

  // ---------------------------------------------------------------------
  // Leaving
  // ---------------------------------------------------------------------

  hasAnyDraftData(): boolean {
    const generalInfo = this.usageSpecForm.get('generalInfo')!.value;
    return !!(
      generalInfo.name ||
      generalInfo.description ||
      (this.usageSpecForm.get('metrics')!.value || []).length > 0
    );
  }

  /**
   * Whether the form holds data that has not been stored in the backend yet.
   * Before the first save any entered data counts; afterwards the current
   * body is compared with the one sent in the last successful save.
   */
  hasUnsavedChanges(): boolean {
    if (!this.isPersisted) return this.hasAnyDraftData();
    return this.serializeSaveBody() !== this.lastSavedBody;
  }

  onBackClick(): void {
    if (this.loading) return;
    if (this.hasUnsavedChanges()) {
      this.showLeaveModal = true;
    } else {
      this.goBack();
    }
  }

  cancelLeave(): void {
    this.showLeaveModal = false;
  }

  discardLeave(): void {
    this.showLeaveModal = false;
    this.goBack();
  }

  confirmLeave(): void {
    if (!this.canSave()) {
      this.usageSpecForm.markAllAsTouched();
      return;
    }
    this.showLeaveModal = false;
    this.saveSpec(() => this.closeEditor(this.isEditMode ? 'USAGE_SPECS._update_success' : 'USAGE_SPECS._draft_saved'));
  }

  goBack() {
    this.eventMessage.emitUsageSpecList(true);
  }

}
