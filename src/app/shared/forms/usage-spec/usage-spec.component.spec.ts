import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { SimpleChange } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { RouterTestingModule } from '@angular/router/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { FormControl } from '@angular/forms';
import { By } from '@angular/platform-browser';

import { UsageSpecComponent } from './usage-spec.component';
import { UsageServiceService } from 'src/app/services/usage-service.service';
import { UsageSpecMetricsComponent } from './usage-spec-metrics/usage-spec-metrics.component';
import { EventMessageService } from 'src/app/services/event-message.service';
import { of, throwError } from 'rxjs';

describe('UsageSpecComponent', () => {
  let component: UsageSpecComponent;
  let fixture: ComponentFixture<UsageSpecComponent>;
  let httpMock: HttpTestingController;
  let name: FormControl;

  function expectChecks(value: string, limit = 1, partyId = 'party-1') {
    return ['Active', 'Launched'].map(status => {
      const req = httpMock.expectOne(request =>
        request.url === `${UsageServiceService.BASE_URL}/usage/usageSpecification`
        && request.params.get('lifecycleStatus') === status
      );
      expect(req.request.method).toBe('GET');
      expect(req.request.params.get('name')).toBe(value);
      expect(req.request.params.get('relatedParty.id')).toBe(partyId);
      expect(req.request.params.get('limit')).toBe(String(limit));
      expect(req.request.headers.has('X-Filtered-Pagination-Token')).toBeFalse();
      return req;
    });
  }

  function addMetric() {
    component.usageSpecForm.get('metrics')?.setValue([{ name: 'API calls', valueType: 'number' }]);
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UsageSpecComponent, HttpClientTestingModule, RouterTestingModule, TranslateModule.forRoot()]
    }).compileComponents();

    fixture = TestBed.createComponent(UsageSpecComponent);
    component = fixture.componentInstance;
    component.partyId = 'party-1';
    httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    name = component.usageSpecForm.get('generalInfo.name') as FormControl;
  });

  afterEach(() => httpMock.verify());

  it('does not fetch all specifications when the form opens', fakeAsync(() => {
    tick(1000);
    httpMock.expectNone(() => true);
    expect(name.hasError('required')).toBeTrue();
  }));

  it('waits for 500 ms without typing and checks only the latest name', fakeAsync(() => {
    name.setValue('R');
    expect(name.pending).toBeTrue();
    tick(300);
    name.setValue('Re');
    tick(300);
    name.setValue(' Requests ');
    tick(499);
    httpMock.expectNone(() => true);
    expect(component.validateCurrentStep()).toBeFalse();

    tick(1);
    const [active, launched] = expectChecks('Requests');
    active.flush([]);
    expect(name.pending).toBeTrue();
    launched.flush([]);
    expect(name.valid).toBeTrue();
    expect(component.validateCurrentStep()).toBeTrue();
  }));

  for (const status of ['Active', 'Launched']) {
    it(`rejects a name matching a ${status} specification`, fakeAsync(() => {
      name.markAsDirty();
      name.setValue('Requests');
      tick(500);
      const [active, launched] = expectChecks('Requests');
      active.flush(status === 'Active' ? [{ id: 'other' }] : []);
      launched.flush(status === 'Launched' ? [{ id: 'other' }] : []);

      expect(name.hasError('nonUniqueName')).toBeTrue();
      expect(component.validateCurrentStep()).toBeFalse();
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('USAGE_SPECS._unique');
      expect(fixture.nativeElement.querySelector('[data-cy="usageSpecNext"]').disabled).toBeTrue();
    }));
  }

  it('allows reusing a deleted name when neither live state contains a match', fakeAsync(() => {
    name.setValue('Retired metric');
    tick(500);
    expectChecks('Retired metric').forEach(req => req.flush([]));
    expect(name.valid).toBeTrue();
    // No unfiltered request or Retired/Obsolete query should be sent.
    httpMock.expectNone(() => true);
  }));

  it('blocks advancing and submission throughout the debounce and both responses', fakeAsync(() => {
    const create = spyOn(TestBed.inject(UsageServiceService), 'postUsageSpec').and.returnValue(of({ id: 'created' }) as any);
    addMetric();
    name.setValue('Requests');
    component.goToStep(1);
    component.submitForm();
    expect(component.currentStep).toBe(0);
    expect(create).not.toHaveBeenCalled();
    tick(500);
    const [active, launched] = expectChecks('Requests');
    active.flush([]);
    component.submitForm();
    expect(create).not.toHaveBeenCalled();
    expect(component.usageSpecForm.pending).toBeTrue();

    launched.flush([]);
    component.submitForm();
    expect(create).toHaveBeenCalledTimes(1);
  }));

  it('disables the edit submit button and blocks direct writes while pending', fakeAsync(() => {
    component.formType = 'update';
    addMetric();
    name.setValue('Requests');
    const service = TestBed.inject(UsageServiceService);
    const post = spyOn(service, 'postUsageSpec');
    const patch = spyOn(service, 'updateUsageSpec');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="status"]').textContent).toContain('USAGE_SPECS._checking_name');
    component.currentStep = 1;
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-cy="btnCreateUsageSpec"]').disabled).toBeTrue();
    component.submitForm();
    component.confirmLeave();
    component.formType = 'create';
    component.submitForm();
    expect(post).not.toHaveBeenCalled();
    expect(patch).not.toHaveBeenCalled();
    tick(500);
    expectChecks('Requests').forEach(req => req.flush([]));
  }));

  it('ignores the specification being edited and requests room for a second match', fakeAsync(() => {
    component.formType = 'update';
    component.usageSpec = { id: 'current' };
    name.setValue('Requests');
    tick(500);
    const [active, launched] = expectChecks('Requests', 2);
    active.flush([]);
    launched.flush([{ id: 'current' }]);
    expect(name.valid).toBeTrue();
  }));

  it('still rejects another match alongside the edited specification', fakeAsync(() => {
    component.formType = 'update';
    component.usageSpec = { id: 'current' };
    name.setValue('Requests');
    tick(500);
    const [active, launched] = expectChecks('Requests', 2);
    active.flush([{ id: 'current' }, { id: 'other' }]);
    launched.flush([]);
    expect(name.hasError('nonUniqueName')).toBeTrue();
  }));

  it('cancels in-flight checks when the name changes', fakeAsync(() => {
    name.setValue('Old name');
    tick(500);
    const previous = expectChecks('Old name');
    name.setValue('New name');
    expect(previous.every(req => req.cancelled)).toBeTrue();
    expect(name.pending).toBeTrue();
    tick(500);
    expectChecks('New name').forEach(req => req.flush([]));
    expect(name.valid).toBeTrue();
  }));

  it('blocks validation on network failure and checks again after another edit', fakeAsync(() => {
    name.setValue('Requests');
    tick(500);
    const [active, launched] = expectChecks('Requests');
    active.flush('Unavailable', { status: 503, statusText: 'Service unavailable' });
    expect(launched.cancelled).toBeTrue();
    expect(name.hasError('nameCheckFailed')).toBeTrue();
    expect(component.validateCurrentStep()).toBeFalse();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('USAGE_SPECS._name_check_error');

    name.setValue('Requests again');
    tick(500);
    expectChecks('Requests again').forEach(req => req.flush([]));
    expect(name.valid).toBeTrue();
  }));

  it('does not query invalid names', fakeAsync(() => {
    for (const value of ['', '   ', 'a'.repeat(101)]) {
      name.setValue(value);
      tick(500);
      expect(name.invalid).toBeTrue();
      httpMock.expectNone(() => true);
    }
  }));

  it('requires a provider and rechecks when the provider changes', fakeAsync(() => {
    component.partyId = '';
    name.setValue('Requests');
    expect(name.hasError('nameCheckFailed')).toBeTrue();
    tick(500);
    httpMock.expectNone(() => true);

    component.partyId = 'party-1';
    component.ngOnChanges({ partyId: new SimpleChange('', 'party-1', false) });
    tick(500);
    const oldRequests = expectChecks('Requests');
    component.partyId = 'party-2';
    component.ngOnChanges({ partyId: new SimpleChange('party-1', 'party-2', false) });
    expect(oldRequests.every(req => req.cancelled)).toBeTrue();
    tick(500);
    expectChecks('Requests', 1, 'party-2').forEach(req => req.flush([]));
    expect(name.valid).toBeTrue();
  }));

  it('cancels checks when the form is destroyed', fakeAsync(() => {
    name.setValue('Requests');
    tick(500);
    const requests = expectChecks('Requests');
    fixture.destroy();
    expect(requests.every(req => req.cancelled)).toBeTrue();
  }));

  it('creates a specification only after validation, using the checked trimmed name', fakeAsync(() => {
    addMetric();
    name.setValue(' Requests ');
    tick(500);
    expectChecks('Requests').forEach(req => req.flush([]));
    component.submitForm();
    const post = httpMock.expectOne(request => request.method === 'POST');
    expect(post.request.body.name).toBe('Requests');
    expect(post.request.body.relatedParty[0].id).toBe('party-1');
    post.flush({ id: 'created' });
  }));

  it('updates with the checked name instead of an older debounced subform value', fakeAsync(() => {
    component.formType = 'update';
    component.usageSpec = { id: 'current', name: 'Original', lifecycleStatus: 'Active', specCharacteristic: [] };
    (component as any).formChanges = {
      generalInfo: { currentValue: { name: 'Older edit', description: '' } }
    };
    addMetric();
    name.setValue(' Latest edit ');
    tick(500);
    expectChecks('Latest edit', 2).forEach(req => req.flush([]));
    component.submitForm();
    const patch = httpMock.expectOne(request => request.method === 'PATCH');
    expect(patch.request.body.name).toBe('Latest edit');
    patch.flush({});
    tick();
  }));

  it('blocks saving when no metrics have been added', fakeAsync(() => {
    name.setValue('Requests');
    tick(500);
    expectChecks('Requests').forEach(req => req.flush([]));
    component.goToStep(1);
    fixture.detectChanges();
    expect(component.validateCurrentStep()).toBeFalse();
    expect(fixture.nativeElement.querySelector('[data-cy="btnCreateUsageSpec"]').disabled).toBeTrue();
    component.submitForm();
    httpMock.expectNone(() => true);
  }));

  it('allows saving after validating the name and adding a metric', fakeAsync(() => {
    name.setValue('Requests');
    tick(500);
    expectChecks('Requests').forEach(req => req.flush([]));
    component.goToStep(1);
    addMetric();
    fixture.detectChanges();
    expect(component.validateCurrentStep()).toBeTrue();
    expect(fixture.nativeElement.querySelector('[data-cy="btnCreateUsageSpec"]').disabled).toBeFalse();
  }));

  for (const formType of ['create', 'update'] as const) {
    it(`blocks progression and ${formType} requests for duplicate rows in the complete list`, fakeAsync(() => {
      component.formType = formType;
      component.usageSpec = { id: 'outer', specCharacteristic: [] };
      name.setValue('Outer metric');
      tick(500);
      expectChecks('Outer metric', formType === 'update' ? 2 : 1).forEach(req => req.flush([]));
      component.usageSpecForm.get('metrics')?.setValue([
        { id: 'first', name: 'Requests per minute' },
        { id: 'second', name: ' REQUESTS PER MINUTE ' }
      ]);
      component.currentStep = 1;
      component.highestStep = 1;
      fixture.detectChanges();

      expect(component.usageSpecForm.get('metrics')?.hasError('duplicateMetricNames')).toBeTrue();
      expect(component.validateCurrentStep()).toBeFalse();
      expect(fixture.nativeElement.querySelector('[data-cy="duplicateMetricNamesError"]').textContent).toContain('USAGE_SPECS._duplicate_metric_names');
      expect(fixture.nativeElement.querySelector('[data-cy="btnCreateUsageSpec"]').disabled).toBeTrue();
      component.submitForm();
      component.confirmLeave();
      component.currentStep = 0;
      component.saveAndContinue();
      httpMock.expectNone(() => true);
    }));

    it(`allows ${formType} after a duplicate row is removed and submits only the remaining row`, fakeAsync(() => {
      component.formType = formType;
      component.usageSpec = { id: 'outer', lifecycleStatus: 'Active', specCharacteristic: [] };
      name.setValue('Outer metric');
      tick(500);
      expectChecks('Outer metric', formType === 'update' ? 2 : 1).forEach(req => req.flush([]));
      component.usageSpecForm.get('metrics')?.setValue([
        { id: 'first', name: 'Requests', description: 'Keep this', valueType: 'number', custom: 'preserved' },
        { id: 'second', name: 'requests', description: 'Remove this', valueType: 'number' }
      ]);
      component.currentStep = 1;
      component.highestStep = 1;
      fixture.detectChanges();
      const child = fixture.debugElement.query(By.directive(UsageSpecMetricsComponent)).componentInstance as UsageSpecMetricsComponent;
      child.deleteMetric(child.metrics[1]);
      fixture.detectChanges();
      expect(component.usageSpecForm.valid).toBeTrue();
      expect(fixture.nativeElement.querySelector('[data-cy="duplicateMetricNamesError"]')).toBeNull();
      component.submitForm();
      const req = httpMock.expectOne(request => request.method === (formType === 'create' ? 'POST' : 'PATCH'));
      expect(req.request.body.specCharacteristic).toEqual([
        { name: 'Requests', description: 'Keep this', valueType: 'number', custom: 'preserved' }
      ]);
      req.flush({ id: 'outer' });
      tick();
    }));
  }

  it('validates duplicate rows loaded for editing without mutating the original specification', fakeAsync(() => {
    component.formType = 'update';
    const original = [
      { id: 'server-1', name: 'Requests', valueType: 'number' },
      { id: 'server-2', name: 'Requests', valueType: 'number' }
    ];
    component.usageSpec = { id: 'outer', name: 'Outer metric', specCharacteristic: original };
    component.loadUsageSpecData();
    tick(500);
    expectChecks('Outer metric', 2).forEach(req => req.flush([]));
    expect(component.usageSpecForm.get('metrics')?.hasError('duplicateMetricNames')).toBeTrue();
    expect(component.usageSpec.specCharacteristic).toBe(original);
    expect(original.map(metric => metric.id)).toEqual(['server-1', 'server-2']);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-cy="duplicateMetricNamesError"]')).not.toBeNull();
    component.currentStep = 1;
    fixture.detectChanges();
    const child = fixture.debugElement.query(By.directive(UsageSpecMetricsComponent)).componentInstance as UsageSpecMetricsComponent;
    child.deleteMetric(child.metrics[1]);
    expect(component.usageSpecForm.valid).toBeTrue();
    expect(original.length).toBe(2);
  }));

  it('updates the current list after adding and deleting rows, even if an older change event arrives', fakeAsync(() => {
    component.formType = 'update';
    component.usageSpec = { id: 'outer', lifecycleStatus: 'Active', specCharacteristic: [] };
    name.setValue('Outer metric');
    tick(500);
    expectChecks('Outer metric', 2).forEach(req => req.flush([]));
    component.usageSpecForm.get('metrics')?.setValue([{ id: 'existing', name: 'Requests', valueType: 'number' }]);
    component.currentStep = 1;
    fixture.detectChanges();
    const child = fixture.debugElement.query(By.directive(UsageSpecMetricsComponent)).componentInstance as UsageSpecMetricsComponent;
    child.metricsForm.patchValue({ name: 'Temporary' });
    child.saveMetric();
    const staleRows = [...child.metrics];
    child.deleteMetric(child.metrics[1]);
    TestBed.inject(EventMessageService).emitSubformChange({
      subformType: 'metrics', isDirty: true, dirtyFields: ['creatingMetrics'], originalValue: [], currentValue: staleRows
    });
    component.submitForm();
    const req = httpMock.expectOne(request => request.method === 'PATCH');
    expect(req.request.body.specCharacteristic).toEqual([{ name: 'Requests', valueType: 'number' }]);
    req.flush({});
    tick();
  }));

  it('checks inner names locally without requesting names from the backend', fakeAsync(() => {
    name.setValue('Outer metric');
    tick(500);
    expectChecks('Outer metric').forEach(req => req.flush([]));
    component.currentStep = 1;
    fixture.detectChanges();
    const child = fixture.debugElement.query(By.directive(UsageSpecMetricsComponent)).componentInstance as UsageSpecMetricsComponent;
    child.metricsForm.patchValue({ name: 'Requests' });
    child.saveMetric();
    child.metricsForm.patchValue({ name: ' requests ' });
    child.saveMetric();
    expect(child.metrics.length).toBe(1);
    tick(1000);
    httpMock.expectNone(() => true);
  }));

  it('preserves the exact name and metadata of an existing metric referenced by usage prices', fakeAsync(() => {
    component.formType = 'update';
    component.usageSpec = {
      id: 'outer', name: 'Outer metric', lifecycleStatus: 'Launched',
      specCharacteristic: [{ name: ' Requests ', description: 'Original', valueType: 'number', custom: 'preserved' }]
    };
    component.loadUsageSpecData();
    tick(500);
    expectChecks('Outer metric', 2).forEach(req => req.flush([]));
    component.submitForm();
    const req = httpMock.expectOne(request => request.method === 'PATCH');
    expect(req.request.body.specCharacteristic).toEqual([
      { name: ' Requests ', description: 'Original', valueType: 'number', custom: 'preserved' }
    ]);
    req.flush({});
    tick();
  }));

  describe('saving and leaving', () => {
    let service: UsageServiceService;
    let eventMessage: EventMessageService;

    beforeEach(() => {
      service = TestBed.inject(UsageServiceService);
      eventMessage = TestBed.inject(EventMessageService);
    });

    function validName(value = 'Requests', limit = 1) {
      name.setValue(value);
      tick(500);
      expectChecks(value, limit).forEach(req => req.flush([]));
    }

    function openExisting(spec: any) {
      component.formType = 'update';
      component.usageSpec = spec;
      component.ngOnInit();
      tick(500);
      expectChecks(spec.name, 2).forEach(req => req.flush([]));
      fixture.detectChanges();
    }

    function button(cy: string): HTMLButtonElement {
      return fixture.nativeElement.querySelector(`[data-cy="${cy}"]`);
    }

    const existing = () => ({
      id: 'spec-1', name: 'Requests', description: 'Desc', lifecycleStatus: 'Active',
      specCharacteristic: [{ name: 'API calls', valueType: 'number' }]
    });

    it('should have only the general info and metrics steps', () => {
      expect(component.steps).toEqual(['USAGE_SPECS._general_info', 'USAGE_SPECS._metrics']);
      expect(fixture.nativeElement.querySelectorAll('[data-cy="usageSpecStep"]').length).toBe(2);
    });

    it('should not save general info while creating, and create the spec with the final save', fakeAsync(() => {
      const post = spyOn(service, 'postUsageSpec').and.returnValue(of({ id: 'created', lifecycleStatus: 'Active' }) as any);
      const stats = spyOn(eventMessage, 'emitProviderStatsTransition');
      validName();
      fixture.detectChanges();
      expect(button('usageSpecNext').textContent).toContain('USAGE_SPECS._continue');

      button('usageSpecNext').click();
      expect(component.currentStep).toBe(1);
      expect(post).not.toHaveBeenCalled();

      addMetric();
      component.submitForm();
      expect(post).toHaveBeenCalledOnceWith({
        name: 'Requests', description: '', specCharacteristic: [{ name: 'API calls', valueType: 'number' }],
        lifecycleStatus: 'Active', relatedParty: [jasmine.objectContaining({ id: 'party-1' })]
      } as any);
      expect(stats).toHaveBeenCalledOnceWith({ entity: 'usageSpecification', previousLifecycleStatus: null, nextLifecycleStatus: 'Active' });
      fixture.detectChanges();
      const text = fixture.nativeElement.textContent;
      expect(text).toContain('USAGE_SPECS._saved_title');
      expect(text).toContain('USAGE_SPECS._saved_desc');
      expect(text).not.toContain('_saved_title_edit');
    }));

    it('should close as a draft with Later', fakeAsync(() => {
      spyOn(service, 'postUsageSpec').and.returnValue(of({ id: 'created' }) as any);
      const toast = spyOn(eventMessage, 'emitSpecCreated');
      const list = spyOn(eventMessage, 'emitUsageSpecList');
      validName();
      addMetric();
      component.submitForm();

      component.finishAsDraft();

      expect(toast).toHaveBeenCalledWith('USAGE_SPECS._draft_saved');
      expect(list).toHaveBeenCalledWith(true);
      expect(component.showSuccessModal).toBeFalse();
    }));

    it('should validate the saved spec from the modal', fakeAsync(() => {
      spyOn(service, 'postUsageSpec').and.returnValue(of({ id: 'created' }) as any);
      const patch = spyOn(service, 'updateUsageSpec').and.returnValue(of({}) as any);
      const stats = spyOn(eventMessage, 'emitProviderStatsTransition');
      const toast = spyOn(eventMessage, 'emitSpecCreated');
      validName();
      addMetric();
      component.submitForm();

      component.validateSpec();

      expect(patch).toHaveBeenCalledOnceWith({ lifecycleStatus: 'Launched' }, 'created');
      expect(stats).toHaveBeenCalledWith({ entity: 'usageSpecification', previousLifecycleStatus: 'Active', nextLifecycleStatus: 'Launched' });
      expect(toast).toHaveBeenCalledWith('USAGE_SPECS._validate_success');
    }));

    it('should show the error and stay when the save fails', fakeAsync(() => {
      spyOn(service, 'postUsageSpec').and.returnValue(throwError(() => ({ status: 500, error: { error: 'Boom' } })));
      const list = spyOn(eventMessage, 'emitUsageSpecList');
      validName();
      addMetric();
      component.submitForm();
      fixture.detectChanges();

      expect(component.loading).toBeFalse();
      expect(component.showSuccessModal).toBeFalse();
      expect(button('usageSpecError').textContent).toContain('USAGE_SPECS._create_error');
      expect(list).not.toHaveBeenCalled();
      tick(3000);
    }));

    it('should save edits with Save and continue, sending only the edited fields', fakeAsync(() => {
      openExisting(existing());
      const patch = spyOn(service, 'updateUsageSpec').and.returnValue(of({ id: 'spec-1', lifecycleStatus: 'Active' }) as any);
      expect(button('usageSpecNext').textContent).toContain('USAGE_SPECS._save_continue');
      validName('Renamed', 2);

      component.saveAndContinue();

      expect(patch).toHaveBeenCalledOnceWith({
        name: 'Renamed', description: 'Desc', specCharacteristic: [{ name: 'API calls', valueType: 'number' }]
      } as any, 'spec-1');
      expect(component.currentStep).toBe(1);

      component.submitForm();
      expect(patch).toHaveBeenCalledTimes(1);
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('USAGE_SPECS._saved_title_edit');
      expect(fixture.nativeElement.textContent).toContain('USAGE_SPECS._saved_desc_edit');
    }));

    it('should not offer validation when saving a spec that is already validated', fakeAsync(() => {
      openExisting({ ...existing(), lifecycleStatus: 'Launched' });
      spyOn(service, 'updateUsageSpec').and.returnValue(of({ id: 'spec-1', lifecycleStatus: 'Launched' }) as any);
      const toast = spyOn(eventMessage, 'emitSpecCreated');
      component.usageSpecForm.get('generalInfo.description')?.setValue('Changed');

      component.submitForm();

      expect(component.showSuccessModal).toBeFalse();
      expect(toast).toHaveBeenCalledWith('USAGE_SPECS._update_success');
    }));

    it('should leave an untouched existing spec without asking', fakeAsync(() => {
      openExisting(existing());
      const list = spyOn(eventMessage, 'emitUsageSpecList');

      component.onBackClick();

      expect(component.showLeaveModal).toBeFalse();
      expect(list).toHaveBeenCalledWith(true);
    }));

    it('should ask before leaving with unsaved changes, also from the header', fakeAsync(() => {
      const list = spyOn(eventMessage, 'emitUsageSpecList');
      name.setValue('Draft');
      fixture.detectChanges();

      button('usageSpecCancel').click();
      fixture.detectChanges();
      expect(component.showLeaveModal).toBeTrue();
      expect(button('usageSpecLeaveModal')).not.toBeNull();
      component.cancelLeave();

      eventMessage.emitLeaveUsageSpecEditorRequest();
      expect(component.showLeaveModal).toBeTrue();
      expect(list).not.toHaveBeenCalled();
      tick(500);
      expectChecks('Draft').forEach(req => req.flush([]));
    }));

    it('should leave without saving when discarding', fakeAsync(() => {
      const post = spyOn(service, 'postUsageSpec');
      const list = spyOn(eventMessage, 'emitUsageSpecList');
      validName();
      component.onBackClick();

      component.discardLeave();

      expect(post).not.toHaveBeenCalled();
      expect(list).toHaveBeenCalledWith(true);
    }));

    it('should only save a draft from the leave modal once the required data is complete', fakeAsync(() => {
      const post = spyOn(service, 'postUsageSpec').and.returnValue(of({ id: 'created' }) as any);
      const toast = spyOn(eventMessage, 'emitSpecCreated');
      validName();
      component.onBackClick();
      fixture.detectChanges();
      expect(button('usageSpecLeaveSave').disabled).toBeTrue();
      component.confirmLeave();
      expect(post).not.toHaveBeenCalled();

      addMetric();
      component.confirmLeave();

      expect(post).toHaveBeenCalledTimes(1);
      expect(toast).toHaveBeenCalledWith('USAGE_SPECS._draft_saved');
    }));

    it('should only reach steps already reached from the stepper while creating', fakeAsync(() => {
      validName();
      component.handleStepClick(1);
      expect(component.currentStep).toBe(0);
      component.saveAndContinue();
      component.handleStepClick(0);
      component.handleStepClick(1);
      expect(component.currentStep).toBe(1);
    }));

    it('should let the stepper jump to the metrics step when editing, without saving', fakeAsync(() => {
      openExisting(existing());
      const patch = spyOn(service, 'updateUsageSpec');
      component.usageSpecForm.get('generalInfo.description')?.setValue('Changed');

      component.handleStepClick(1);

      expect(component.currentStep).toBe(1);
      expect(patch).not.toHaveBeenCalled();
    }));
  });
});
