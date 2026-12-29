import { Location } from '@angular/common';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { Component, NO_ERRORS_SCHEMA } from '@angular/core';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslateModule } from '@ngx-translate/core';
import { Subject } from 'rxjs';
import { AppRoutingModule } from 'src/app/app-routing.module';
import { AuthGuard } from 'src/app/guard/auth.guard';
import { ServiceSpecServiceService } from 'src/app/services/service-spec-service.service';
import { MarkdownTextareaComponent } from 'src/app/shared/forms/markdown-textarea/markdown-textarea.component';
import { OfferComponent } from 'src/app/shared/forms/offer/offer.component';
import { CreateOfferComponent } from './offerings/seller-offer/create-offer/create-offer.component';
import { CreateProductSpecComponent } from './offerings/seller-product-spec/create-product-spec/create-product-spec.component';
import { CreateResourceSpecComponent } from './offerings/seller-resource-spec/create-resource-spec/create-resource-spec.component';
import { CreateServiceSpecComponent } from './offerings/seller-service-spec/create-service-spec/create-service-spec.component';
import { SellerOfferingsComponent } from './seller-offerings.component';

@Component({ template: '' })
class PreviousPageComponent {}

describe('Browser history in My Offerings', () => {
  const previousUrl = '/dashboard?source=history';
  const dialog = '[role="dialog"][aria-labelledby="wizard-leave-title"]';
  let router: Router;
  let location: Location;
  let harness: RouterTestingHarness;
  let workspace: SellerOfferingsComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        AppRoutingModule, HttpClientTestingModule, TranslateModule.forRoot(),
        FormsModule, ReactiveFormsModule, MarkdownTextareaComponent, OfferComponent
      ],
      declarations: [
        PreviousPageComponent, SellerOfferingsComponent, CreateOfferComponent,
        CreateProductSpecComponent, CreateServiceSpecComponent, CreateResourceSpecComponent
      ],
      providers: [{ provide: AuthGuard, useValue: { canActivate: () => true } }],
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();

    router = TestBed.inject(Router);
    location = TestBed.inject(Location);
    // Keep the actual workspace route and router options, replacing only the destination.
    router.resetConfig(router.config.map(route =>
      route.path === 'dashboard' ? { ...route, component: PreviousPageComponent } : route
    ));
    router.setUpLocationChangeListener();
    spyOn(localStorage, 'setItem');
    harness = await RouterTestingHarness.create(previousUrl);
    workspace = await harness.navigateByUrl('/my-offerings', SellerOfferingsComponent);
  });

  function typeName(): HTMLInputElement {
    harness.detectChanges();
    const input = harness.routeNativeElement!.querySelector<HTMLInputElement>('input[formControlName="name"]')!;
    input.value = 'QA Back Check';
    input.dispatchEvent(new Event('input'));
    harness.detectChanges();
    return input;
  }

  function back(): void {
    location.back();
    tick();
    harness.detectChanges();
  }

  function choose(action: string): void {
    const buttons = harness.routeNativeElement!.querySelectorAll<HTMLButtonElement>(dialog + ' button');
    const button = Array.from(buttons).find(item => item.textContent?.trim().endsWith(action));
    if (!button) throw new Error(`Missing leave action: ${action}`);
    button.click();
    tick();
    harness.detectChanges();
  }

  for (const open of ['goToCreateProdSpec', 'goToCreateServSpec', 'goToCreateResSpec', 'goToCreateOffer'] as const) {
    it(`keeps the form on stay and goes back to the original URL on discard (${open})`, fakeAsync(() => {
      workspace[open]();
      const input = typeName();

      back();
      expect(router.url).toBe('/my-offerings');
      expect(harness.routeNativeElement!.querySelectorAll(dialog).length).toBe(1);
      choose('_continue_editing');
      expect(location.path()).toBe('/my-offerings');
      expect(harness.routeNativeElement!.querySelector(dialog)).toBeNull();
      expect(input.isConnected).toBeTrue();
      expect(input.value).toBe('QA Back Check');

      back();
      choose('_leave_discard');
      expect(router.url).toBe(previousUrl);
      TestBed.inject(HttpTestingController).expectNone(req => ['POST', 'PATCH'].includes(req.method));
    }));
  }

  it('resets the pending decision if Forward supersedes Back, so Cancel still returns to the list', fakeAsync(() => {
    workspace.goToCreateOffer();
    const input = typeName();
    back();
    expect(harness.routeNativeElement!.querySelector(dialog)).not.toBeNull();

    location.forward();
    tick();
    harness.detectChanges();
    expect(harness.routeNativeElement!.querySelector(dialog)).toBeNull();
    expect(input.value).toBe('QA Back Check');

    harness.routeNativeElement!.querySelector<HTMLButtonElement>('[data-cy="offerCancel"]')!.click();
    harness.detectChanges();
    choose('_leave_discard');
    expect(workspace.show_offers).toBeTrue();
    expect(router.url).toBe('/my-offerings');
  }));

  it('leaves an untouched wizard without opening the modal', fakeAsync(() => {
    workspace.goToCreateProdSpec();
    back();
    expect(router.url).toBe(previousUrl);
  }));

  it('waits for the draft save before completing Back', fakeAsync(() => {
    const save = new Subject<{ id: string }>();
    spyOn(TestBed.inject(ServiceSpecServiceService), 'postServSpec').and.returnValue(save);
    workspace.goToCreateServSpec();
    typeName();
    back();
    choose('_leave_save_draft');
    expect(router.url).toBe('/my-offerings');

    save.next({ id: 'draft' });
    save.complete();
    tick();
    expect(router.url).toBe(previousUrl);
  }));

  it('restores the wizard and allows another Back after a failed save', fakeAsync(() => {
    const save = new Subject<{ id: string }>();
    spyOn(TestBed.inject(ServiceSpecServiceService), 'postServSpec').and.returnValue(save);
    workspace.goToCreateServSpec();
    typeName();
    back();
    choose('_leave_save_draft');
    save.error({ status: 500 });
    tick(3000);
    harness.detectChanges();
    expect(location.path()).toBe('/my-offerings');
    expect(harness.routeNativeElement!.querySelector<HTMLInputElement>('#serv-name')!.value).toBe('QA Back Check');

    back();
    choose('_leave_discard');
    expect(router.url).toBe(previousUrl);
  }));
});
