import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { RouterTestingModule } from '@angular/router/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { of, throwError } from 'rxjs';
import { EventMessageService } from 'src/app/services/event-message.service';
import { ResourceSpecServiceService } from 'src/app/services/resource-spec-service.service';

import { SellerResourceSpecComponent } from './seller-resource-spec.component';

describe('SellerResourceSpecComponent', () => {
  let component: SellerResourceSpecComponent;
  let fixture: ComponentFixture<SellerResourceSpecComponent>;
  let eventMessage: EventMessageService;
  let resourceSpecService: ResourceSpecServiceService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      schemas: [NO_ERRORS_SCHEMA],
      imports: [HttpClientTestingModule, RouterTestingModule, TranslateModule.forRoot()],
      declarations: [SellerResourceSpecComponent]
    })
    .compileComponents();
    
    fixture = TestBed.createComponent(SellerResourceSpecComponent);
    component = fixture.componentInstance;
    eventMessage = TestBed.inject(EventMessageService);
    resourceSpecService = TestBed.inject(ResourceSpecServiceService);
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('goToCreate should emit seller create resource spec event', () => {
    spyOn(eventMessage, 'emitSellerCreateResourceSpec');

    component.goToCreate();

    expect(eventMessage.emitSellerCreateResourceSpec).toHaveBeenCalledWith(true);
  });

  it('goToUpdate should emit seller update resource spec event', () => {
    const res = { id: 'res-1' };
    spyOn(eventMessage, 'emitSellerUpdateResourceSpec');

    component.goToUpdate(res);

    expect(eventMessage.emitSellerUpdateResourceSpec).toHaveBeenCalledWith(res);
  });

  it('onSortChange should map sort options and reload resource specs', () => {
    const getResSpecsSpy = spyOn(component, 'getResSpecs');

    component.onSortChange({ target: { value: 'name' } });
    expect(component.sort).toBe('name');
    expect(getResSpecsSpy).toHaveBeenCalledWith(false);

    component.onSortChange({ target: { value: 'none' } });
    expect(component.sort).toBeUndefined();
  });

  it('deleteRes should require confirmation before deleting a resource spec', () => {
    const updateSpy = spyOn(resourceSpecService, 'updateResSpec').and.returnValue(of({}) as any);
    spyOn(eventMessage, 'emitSpecCreated');
    spyOn(component, 'getResSpecs');
    spyOn(component, 'loadStatusCounts');
    const res = { id: 'res-2', name: 'Resource Spec Two', lifecycleStatus: 'Launched' };

    component.deleteRes(res);

    expect(component.deleteConfirmation).toBe(res);
    expect(updateSpy).not.toHaveBeenCalled();

    component.confirmDeleteRes();

    expect(updateSpy).toHaveBeenCalledOnceWith({ lifecycleStatus: 'Retired' }, 'res-2');
    expect(component.deleteConfirmation).toBeNull();
    expect(component.deleteLoading).toBeFalse();
  });

  it('deleteRes should permanently delete a draft with a DELETE request', () => {
    const deleteSpy = spyOn(resourceSpecService, 'deleteResSpec').and.returnValue(of(undefined) as any);
    const updateSpy = spyOn(resourceSpecService, 'updateResSpec');
    const toastSpy = spyOn(eventMessage, 'emitSpecCreated');
    const statsSpy = spyOn(eventMessage, 'emitProviderStatsTransition');
    spyOn(component, 'getResSpecs');
    spyOn(component, 'loadStatusCounts');

    component.deleteRes({ id: 'res-active', name: 'Draft', lifecycleStatus: 'Active' });
    expect(component.deleteIsPermanent).toBeTrue();
    component.confirmDeleteRes();

    expect(deleteSpy).toHaveBeenCalledOnceWith('res-active');
    expect(updateSpy).not.toHaveBeenCalled();
    expect(toastSpy).toHaveBeenCalledWith('OFFERINGS._resource_spec_delete_permanent_success');
    expect(statsSpy).toHaveBeenCalledOnceWith({
      entity: 'resourceSpecification', previousLifecycleStatus: 'Active', nextLifecycleStatus: null
    });
    expect(component.getResSpecs).toHaveBeenCalled();
  });

  it('deleteRes should warn that deleting a draft is permanent', () => {
    component.deleteRes({ id: 'res-active', name: 'Draft', lifecycleStatus: 'Active' });
    fixture.detectChanges();
    let text = fixture.nativeElement.textContent;
    expect(text).toContain('OFFERINGS._delete_resource_spec_permanent_title');
    expect(text).toContain('OFFERINGS._delete_resource_spec_permanent_desc');
    expect(text).toContain('OFFERINGS._delete_permanently');

    component.cancelDeleteRes();
    component.deleteRes({ id: 'res-launched', name: 'Validated', lifecycleStatus: 'Launched' });
    fixture.detectChanges();
    text = fixture.nativeElement.textContent;
    expect(component.deleteIsPermanent).toBeFalse();
    expect(text).toContain('OFFERINGS._delete_resource_spec_title');
    expect(text).not.toContain('_permanent');
  });

  it('deleteRes should explain why a draft cannot be deleted', () => {
    const reason = 'The spec cannot be deleted because it is used by product offerings';
    spyOn(resourceSpecService, 'deleteResSpec').and.returnValue(throwError(() => ({ status: 409, error: { error: reason } })) as any);
    const toastSpy = spyOn(eventMessage, 'emitSpecCreated');
    const statsSpy = spyOn(eventMessage, 'emitProviderStatsTransition');

    component.deleteRes({ id: 'res-active', lifecycleStatus: 'Active' });
    component.confirmDeleteRes();

    const [message, type] = toastSpy.calls.mostRecent().args;
    expect(message).toContain('OFFERINGS._resource_spec_delete_permanent_error');
    expect(message).toContain('ERRORS._reason');
    expect(type).toBe('error');
    expect(statsSpy).not.toHaveBeenCalled();
    expect(component.deleteConfirmation).toBeNull();
  });

  it('should only show actions for draft and validated resource specs', () => {
    spyOn(component, 'initResources');
    component.resSpecs = [
      { id: 'res-active', name: 'Active', lifecycleStatus: 'Active' },
      { id: 'res-launched', name: 'Launched', lifecycleStatus: 'Launched' },
      { id: 'res-retired', name: 'Retired', lifecycleStatus: 'Retired' },
      { id: 'res-obsolete', name: 'Obsolete', lifecycleStatus: 'Obsolete' }
    ];

    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('[data-cy="resSpecActions"]').length).toBe(2);
    expect(fixture.nativeElement.querySelectorAll('[data-cy="resSpecNoActions"]').length).toBe(2);
  });

  it('cancelDeleteRes should clear pending delete without calling API', () => {
    const updateSpy = spyOn(resourceSpecService, 'updateResSpec').and.returnValue(of({}) as any);

    component.deleteRes({ id: 'res-3', name: 'Resource Spec Three' });
    component.cancelDeleteRes();

    expect(component.deleteConfirmation).toBeNull();
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it('hasLongWord should detect long words and handle undefined', () => {
    expect(component.hasLongWord('short text', 20)).toBeFalse();
    expect(component.hasLongWord('averyveryverylongword', 10)).toBeTrue();
    expect(component.hasLongWord(undefined, 10)).toBeFalse();
  });
});
