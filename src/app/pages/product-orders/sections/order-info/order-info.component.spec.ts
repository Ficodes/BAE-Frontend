import { ComponentFixture, TestBed, fakeAsync, flushMicrotasks, tick } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { RouterTestingModule } from '@angular/router/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';

import { PaginationService } from 'src/app/services/pagination.service';
import { OrderInfoComponent } from './order-info.component';

describe('OrderInfoComponent', () => {
  let component: OrderInfoComponent;
  let fixture: ComponentFixture<OrderInfoComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      schemas: [NO_ERRORS_SCHEMA],
      imports: [OrderInfoComponent, HttpClientTestingModule, RouterTestingModule, TranslateModule.forRoot()]
    })
    .compileComponents();
  });

  beforeEach(fakeAsync(() => {
    fixture = TestBed.createComponent(OrderInfoComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    tick(100);
  }));

  function selectOrder() {
    const line = { id: 'item-1', state: 'acknowledged' };
    const order = {
      id: 'order-1', state: 'acknowledged', billingAccount: { id: 'bill-1', name: 'Billing' },
      productOrderItem: [line], productOrderItems: [{ productOrderItem: line, name: 'Manual' }]
    };
    component.orders = [order];
    component.orderToShow = order;
    component.selectedItem = order.productOrderItems[0];
    component.actionType = 'inProgress';
    component.loading = false;
    return order;
  }

  function nextPatch() {
    return TestBed.inject(HttpTestingController).expectOne(
      req => req.method === 'PATCH' && req.url.endsWith('/productOrder/order-1')
    );
  }

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('locks the actions and uses the returned order for the row and its detail', fakeAsync(() => {
    const order = selectOrder();
    fixture.detectChanges();
    const dialog = fixture.nativeElement.querySelector('#confirmModal');
    component.openModal('inProgress', component.selectedItem);
    expect(dialog.classList.contains('hidden')).toBeFalse();
    const confirm = dialog.querySelector('[data-cy="confirmActionBtn"]');
    const load = spyOn(TestBed.inject(PaginationService), 'getItemsPaginated').and.resolveTo({
      items: [order], nextItems: [], page: 1, page_check: false
    });
    confirm.click();
    component.confirmAction();
    component.getOrders(false);
    fixture.detectChanges();

    expect(Array.from<HTMLButtonElement>(dialog.querySelectorAll('button')).every(button => button.disabled)).toBeTrue();
    expect(dialog.querySelector('[role="progressbar"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-cy="viewOrderDetails"]').disabled).toBeTrue();
    component.toggleShowDetails(order);
    expect(component.showOrderDetails).toBeFalse();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    dialog.click();
    expect(dialog.classList.contains('hidden')).toBeFalse();
    expect(order.productOrderItem[0].state).toBe('acknowledged');

    const statePatch = nextPatch();
    expect(statePatch.request.body.productOrderItem[0].state).toBe('inProgress');
    const returned = {
      id: order.id, state: 'inProgress', billingAccount: { id: 'bill-1' },
      productOrderItem: [{ id: 'item-1', state: 'pending' }], note: [{ text: 'Existing note' }]
    };
    statePatch.flush(returned);
    flushMicrotasks();
    expect(component.orderToShow.productOrderItems[0].productOrderItem.state).toBe('pending');
    expect(component.savingOrder).toBeTrue();

    expect(load).not.toHaveBeenCalled();
    const notePatch = nextPatch();
    expect(notePatch.request.body.note.map((note: any) => note.text)).toEqual([
      'Existing note', 'Order state updated to pending'
    ]);
    notePatch.flush({ ...returned, note: notePatch.request.body.note });
    flushMicrotasks();
    fixture.detectChanges();

    expect(load).toHaveBeenCalledTimes(1);
    expect(component.orders[0]).toBe(component.orderToShow);
    expect(order.productOrderItems[0].name).toBe('Manual');
    expect(order.billingAccount.name).toBe('Billing');
    expect(component.orderToShow.note.length).toBe(2);
    expect(confirm.disabled).toBeFalse();
    expect(dialog.classList.contains('hidden')).toBeTrue();
    expect(dialog.querySelector('[role="progressbar"]')).toBeNull();
  }));

  it('keeps the confirmed state when an older list finishes after the save', fakeAsync(() => {
    const order = selectOrder();
    const page = (items: any[]) => ({ items, nextItems: [], page: 1, page_check: false });
    const stale = structuredClone(order);
    let finishOldList!: (data: any) => void;
    const pending = new Promise(resolve => finishOldList = resolve);
    const load = spyOn(TestBed.inject(PaginationService), 'getItemsPaginated');
    load.and.returnValues(pending, Promise.resolve(page([order])));

    component.getOrders(false);
    component.getOrders(false);
    expect(component.orderActionsDisabled).toBeTrue();
    flushMicrotasks();
    component.confirmAction();
    const returned = { id: order.id, state: 'inProgress', productOrderItem: [{ id: 'item-1', state: 'inProgress' }] };
    nextPatch().flush(returned);
    flushMicrotasks();
    nextPatch().flush(returned);
    flushMicrotasks();
    finishOldList(page([stale]));
    flushMicrotasks();

    component.toggleShowDetails(component.orders[0]);
    expect(component.orderToShow.productOrderItems[0].productOrderItem.state).toBe('inProgress');
  }));

  it('keeps the confirmed state and reports a failed note separately', fakeAsync(() => {
    const order = selectOrder();
    component.confirmAction();
    nextPatch().flush({ id: order.id, state: 'inProgress', productOrderItem: [{ id: 'item-1', state: 'inProgress' }] });
    flushMicrotasks();
    nextPatch().flush({}, { status: 409, statusText: 'Conflict' });
    flushMicrotasks();

    expect(order.productOrderItem[0].state).toBe('inProgress');
    expect(component.orderToShow.note).toBeUndefined();
    expect(component.savingOrder).toBeFalse();
    expect(component.errorMessage).toContain('note');
    tick(3000);
  }));

  it('unlocks without changing the state or writing a note when the state PATCH fails', fakeAsync(() => {
    const order = selectOrder();
    component.confirmAction();
    nextPatch().flush({}, { status: 409, statusText: 'Conflict' });
    flushMicrotasks();

    TestBed.inject(HttpTestingController).expectNone(req => req.method === 'PATCH');
    expect(order.productOrderItem[0].state).toBe('acknowledged');
    expect(component.savingOrder).toBeFalse();
    expect(component.showError).toBeTrue();
    tick(3000);
  }));
});
