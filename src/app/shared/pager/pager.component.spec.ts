import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import { PageQuery, PaginatedList } from 'src/app/models/paginated-list';
import { PagerComponent, buildPagerItems } from './pager.component';

describe('buildPagerItems', () => {
  it('should list every page when there are 7 or fewer', () => {
    expect(buildPagerItems(0, 0)).toEqual([]);
    expect(buildPagerItems(0, 1)).toEqual([0]);
    expect(buildPagerItems(3, 7)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it('should keep the first pages together near the start', () => {
    expect(buildPagerItems(0, 20)).toEqual([0, 1, 2, 3, 4, 'gap', 19]);
    expect(buildPagerItems(3, 20)).toEqual([0, 1, 2, 3, 4, 'gap', 19]);
  });

  it('should show the neighbours of a page in the middle', () => {
    expect(buildPagerItems(9, 20)).toEqual([0, 'gap', 8, 9, 10, 'gap', 19]);
  });

  it('should keep the last pages together near the end', () => {
    expect(buildPagerItems(19, 20)).toEqual([0, 'gap', 15, 16, 17, 18, 19]);
  });

  it('should switch to the middle layout after the first pages', () => {
    expect(buildPagerItems(4, 20)).toEqual([0, 'gap', 3, 4, 5, 'gap', 19]);
    expect(buildPagerItems(4, 8)).toEqual([0, 'gap', 3, 4, 5, 6, 7]);
  });
});

describe('PagerComponent', () => {
  let fixture: ComponentFixture<PagerComponent>;
  const flush = () => new Promise(resolve => setTimeout(resolve, 0));

  function list(count: number, withTotal: boolean): PaginatedList<number> {
    return new PaginatedList<number>({
      pageSize: 3,
      fetch: (query: PageQuery) => Promise.resolve({
        items: Array.from({ length: Math.max(Math.min(query.limit, count - query.offset), 0) }, (_, i) => query.offset + i),
        total: withTotal ? count : undefined
      })
    });
  }

  async function render(pagerList: PaginatedList<number>): Promise<HTMLElement> {
    fixture.componentInstance.list = pagerList;
    await pagerList.reset();
    await flush();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PagerComponent, TranslateModule.forRoot()]
    }).compileComponents();
    fixture = TestBed.createComponent(PagerComponent);
  });

  it('should show load more when the list has no total', async () => {
    const element = await render(list(7, false));

    expect(element.querySelector('[data-cy="loadMore"]')).not.toBeNull();
    expect(element.querySelector('[data-cy="pager"]')).toBeNull();
  });

  it('should show page numbers when the list has a total', async () => {
    const element = await render(list(7, true));

    expect(element.querySelector('[data-cy="loadMore"]')).toBeNull();
    const pages = Array.from(element.querySelectorAll('[data-cy="pagerPage"]')).map(button => button.textContent?.trim());
    expect(pages).toEqual(['1', '2', '3']);
    expect(element.querySelector('[aria-current="page"]')?.textContent?.trim()).toBe('1');
    expect((element.querySelector('[data-cy="pagerPrevious"]') as HTMLButtonElement).disabled).toBeTrue();
  });

  it('should hide the pager when everything fits in one page', async () => {
    const element = await render(list(2, true));

    expect(element.querySelector('[data-cy="pager"]')).toBeNull();
    expect(element.querySelector('[data-cy="loadMore"]')).toBeNull();
  });

  it('should go to the clicked page', async () => {
    const pagerList = list(7, true);
    const element = await render(pagerList);

    (element.querySelectorAll('[data-cy="pagerPage"]')[2] as HTMLButtonElement).click();
    await flush();
    fixture.detectChanges();

    expect(pagerList.pageIndex()).toBe(2);
    expect(pagerList.items()).toEqual([6]);
    expect(element.querySelector('[aria-current="page"]')?.textContent?.trim()).toBe('3');
  });

  it('should scroll back to the list after a page change', async () => {
    const pagerList = list(7, true);
    await render(pagerList);
    const target = document.createElement('div');
    spyOn(target, 'getBoundingClientRect').and.returnValue({ top: -500 } as DOMRect);
    const scrollSpy = spyOn(window, 'scrollTo');
    fixture.componentInstance.scrollTarget = target;

    await fixture.componentInstance.next();

    expect(scrollSpy).toHaveBeenCalled();
  });
});
