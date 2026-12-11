import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { RouterTestingModule } from '@angular/router/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';

import { CreateOfferComponent } from './create-offer.component';

describe('CreateOfferComponent', () => {
  let component: CreateOfferComponent;
  let fixture: ComponentFixture<CreateOfferComponent>;
  let offerForm: any;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      schemas: [NO_ERRORS_SCHEMA],
      declarations: [CreateOfferComponent],
      imports: [HttpClientTestingModule, RouterTestingModule, TranslateModule.forRoot()]
    })
    .compileComponents();

    fixture = TestBed.createComponent(CreateOfferComponent);
    component = fixture.componentInstance;
    offerForm = {
      launchCheck: { loading: false, canPublish: true, reasonKey: '' },
      isPublished: false,
      saveFromPreview: jasmine.createSpy('saveFromPreview').and.resolveTo()
    };
    component.offerForm = offerForm;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should open a read-only preview from the form, and the final preview from the last step', () => {
    component.onPreviewRequested({ name: 'Offer' });
    expect(component.showPreviewModal).toBeTrue();
    expect(component.confirmPublishMode).toBeFalse();

    component.onPublishRequested({ name: 'Offer' });
    expect(component.showPreviewModal).toBeTrue();
    expect(component.confirmPublishMode).toBeTrue();
    expect(component.previewProductOff).toEqual({ name: 'Offer' });
  });

  it('should save as a draft and close the preview', () => {
    component.onPublishRequested({ name: 'Offer' });

    component.saveDraft();

    expect(offerForm.saveFromPreview).toHaveBeenCalledOnceWith(false);
    expect(component.showPreviewModal).toBeFalse();
  });

  it('should publish only when the launch check allows it', () => {
    component.onPublishRequested({ name: 'Offer' });
    offerForm.launchCheck = { loading: false, canPublish: false, reasonKey: 'CREATE_OFFER._publish_blocked_requirements' };

    component.publish();
    expect(offerForm.saveFromPreview).not.toHaveBeenCalled();
    expect(component.showPreviewModal).toBeTrue();

    offerForm.launchCheck = { loading: false, canPublish: true, reasonKey: '' };
    component.publish();
    expect(offerForm.saveFromPreview).toHaveBeenCalledOnceWith(true);
    expect(component.showPreviewModal).toBeFalse();
  });
});
