import { HttpHeaders } from '@angular/common/http';
import { PageQuery, PageResult, PaginatedList, readTotalCount } from './paginated-list';

describe('PaginatedList', () => {
  const PAGE_SIZE = 3;
  const flush = () => new Promise(resolve => setTimeout(resolve, 0));

  function items(count: number, offset = 0): string[] {
    return Array.from({ length: count }, (_, i) => `item-${offset + i}`);
  }

  /** Serves `count` items with the given extras on every page. */
  function source(count: number, extras: (query: PageQuery) => Partial<PageResult<string>> = () => ({})) {
    return jasmine.createSpy('fetch').and.callFake((query: PageQuery) => Promise.resolve({
      items: items(Math.max(Math.min(query.limit, count - query.offset), 0), query.offset),
      ...extras(query)
    }));
  }

  function deferred<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>(r => { resolve = r; });
    return { promise, resolve };
  }

  it('should start empty and in load more mode', () => {
    const list = new PaginatedList<string>({ fetch: source(0), pageSize: PAGE_SIZE });

    expect(list.items()).toEqual([]);
    expect(list.mode()).toBe('loadMore');
    expect(list.loading()).toBeFalse();
    expect(list.hasMore()).toBeFalse();
  });

  it('should reject a page size that is not positive', () => {
    expect(() => new PaginatedList<string>({ fetch: source(0), pageSize: 0 })).toThrowError();
  });

  describe('mode decision', () => {
    it('should use numbered pages when the first page has a total and no cursor', async () => {
      const list = new PaginatedList<string>({ fetch: source(7, () => ({ total: 7 })), pageSize: PAGE_SIZE });

      await list.reset();

      expect(list.mode()).toBe('numbered');
      expect(list.total()).toBe(7);
      expect(list.totalPages()).toBe(3);
      expect(list.items()).toEqual(items(3));
    });

    it('should use load more when the first page has no total', async () => {
      const list = new PaginatedList<string>({ fetch: source(7), pageSize: PAGE_SIZE });

      await list.reset();

      expect(list.mode()).toBe('loadMore');
      expect(list.total()).toBeNull();
    });

    it('should use load more when the first page has a cursor, even with a total', async () => {
      const list = new PaginatedList<string>({
        fetch: source(7, () => ({ total: 7, cursor: 'token' })),
        pageSize: PAGE_SIZE
      });

      await list.reset();

      expect(list.mode()).toBe('loadMore');
      // The total cannot be trusted with a cursor, so it is not exposed.
      expect(list.total()).toBeNull();
    });

    it('should decide again on every reset', async () => {
      let withTotal = true;
      const list = new PaginatedList<string>({
        fetch: source(7, () => (withTotal ? { total: 7 } : {})),
        pageSize: PAGE_SIZE
      });

      await list.reset();
      expect(list.mode()).toBe('numbered');

      withTotal = false;
      await list.reset();
      expect(list.mode()).toBe('loadMore');
    });
  });

  describe('load more mode', () => {
    it('should prefetch the next page and append it on load more', async () => {
      const fetch = source(7);
      const list = new PaginatedList<string>({ fetch, pageSize: PAGE_SIZE });

      await list.reset();
      await flush();

      expect(fetch.calls.allArgs().map(([q]) => q.offset)).toEqual([0, 3]);
      expect(list.hasMore()).toBeTrue();

      await list.loadMore();

      expect(list.items()).toEqual(items(6));
      expect(fetch.calls.allArgs().map(([q]) => q.offset)).toEqual([0, 3, 6]);
    });

    it('should show the prefetched page without waiting for a new request', async () => {
      const third = deferred<PageResult<string>>();
      const fetch = jasmine.createSpy('fetch').and.returnValues(
        Promise.resolve({ items: items(3) }),
        Promise.resolve({ items: items(3, 3) }),
        third.promise
      );
      const list = new PaginatedList<string>({ fetch, pageSize: PAGE_SIZE });

      await list.reset();
      await flush();
      await list.loadMore();

      // The third request is still pending, but the second page is already shown.
      expect(list.items()).toEqual(items(6));
      expect(list.loadingMore()).toBeFalse();
    });

    it('should stop after a short page', async () => {
      const fetch = source(5);
      const list = new PaginatedList<string>({ fetch, pageSize: PAGE_SIZE });

      await list.reset();
      await flush();
      await list.loadMore();

      expect(list.items()).toEqual(items(5));
      expect(list.hasMore()).toBeFalse();
      expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('should hide load more when the prefetched page is empty', async () => {
      const list = new PaginatedList<string>({ fetch: source(3), pageSize: PAGE_SIZE });

      await list.reset();
      expect(list.hasMore()).toBeTrue();

      await flush();
      expect(list.hasMore()).toBeFalse();
    });

    it('should send the cursor of each page with the next request', async () => {
      const fetch = source(9, query => ({ total: 9, cursor: `after-${query.offset}`, hasMore: query.offset < 6 }));
      const list = new PaginatedList<string>({ fetch, pageSize: PAGE_SIZE });

      await list.reset();
      await flush();
      await list.loadMore();

      expect(fetch.calls.allArgs().map(([q]) => q.cursor)).toEqual([null, 'after-0', 'after-3']);
      expect(list.items()).toEqual(items(6));
    });

    it('should follow an explicit hasMore from the source', async () => {
      const fetch = source(9, () => ({ hasMore: false }));
      const list = new PaginatedList<string>({ fetch, pageSize: PAGE_SIZE });

      await list.reset();

      expect(list.hasMore()).toBeFalse();
      expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('should retry a failed prefetch when the user clicks load more', async () => {
      const fetch = jasmine.createSpy('fetch').and.returnValues(
        Promise.resolve({ items: items(3) }),
        Promise.reject(new Error('network')),
        Promise.resolve({ items: items(3, 3) }),
        Promise.resolve({ items: [] })
      );
      spyOn(console, 'warn');
      const list = new PaginatedList<string>({ fetch, pageSize: PAGE_SIZE });

      await list.reset();
      await flush();
      await list.loadMore();

      expect(list.items()).toEqual(items(6));
      expect(fetch.calls.argsFor(2)[0].offset).toBe(3);
    });
  });

  describe('numbered mode', () => {
    it('should replace the items when moving to another page', async () => {
      const list = new PaginatedList<string>({ fetch: source(7, () => ({ total: 7 })), pageSize: PAGE_SIZE });

      await list.reset();
      await list.goToPage(1);

      expect(list.pageIndex()).toBe(1);
      expect(list.items()).toEqual(items(3, 3));

      await list.goToPage(2);
      expect(list.items()).toEqual(items(1, 6));
      expect(list.hasNext()).toBeFalse();
      expect(list.hasPrevious()).toBeTrue();
    });

    it('should prefetch the next page only', async () => {
      const fetch = source(7, () => ({ total: 7 }));
      const list = new PaginatedList<string>({ fetch, pageSize: PAGE_SIZE });

      await list.reset();
      await flush();
      expect(fetch.calls.allArgs().map(([q]) => q.offset)).toEqual([0, 3]);

      await list.goToPage(2);
      await flush();
      // Page 3 is the last one: nothing is fetched after it.
      expect(fetch.calls.allArgs().map(([q]) => q.offset)).toEqual([0, 3, 6]);
    });

    it('should show the prefetched next page without a spinner', async () => {
      const list = new PaginatedList<string>({ fetch: source(9, () => ({ total: 9 })), pageSize: PAGE_SIZE });
      await list.reset();
      await flush();

      const navigation = list.nextPage();
      expect(list.loadingMore()).toBeFalse();
      await navigation;

      expect(list.items()).toEqual(items(3, 3));
    });

    it('should not request a visited page again', async () => {
      const fetch = source(9, () => ({ total: 9 }));
      const list = new PaginatedList<string>({ fetch, pageSize: PAGE_SIZE });

      await list.reset();
      await list.nextPage();
      await flush();
      const calls = fetch.calls.count();

      await list.previousPage();

      expect(list.items()).toEqual(items(3));
      expect(fetch.calls.count()).toBe(calls);
    });

    it('should show a spinner when jumping to a page that was not prefetched', async () => {
      const later = deferred<PageResult<string>>();
      const fetch = jasmine.createSpy('fetch').and.callFake((query: PageQuery) =>
        query.offset === 9 ? later.promise : Promise.resolve({ items: items(3, query.offset), total: 12 }));
      const list = new PaginatedList<string>({ fetch, pageSize: PAGE_SIZE });
      await list.reset();

      const navigation = list.goToPage(3);
      expect(list.loadingMore()).toBeTrue();

      later.resolve({ items: items(3, 9), total: 12 });
      await navigation;

      expect(list.loadingMore()).toBeFalse();
      expect(list.items()).toEqual(items(3, 9));
    });

    it('should keep only the last requested page when navigating quickly', async () => {
      const slow = deferred<PageResult<string>>();
      const fetch = jasmine.createSpy('fetch').and.callFake((query: PageQuery) =>
        query.offset === 9 ? slow.promise : Promise.resolve({ items: items(3, query.offset), total: 15 }));
      const list = new PaginatedList<string>({ fetch, pageSize: PAGE_SIZE });
      await list.reset();

      const first = list.goToPage(3);
      await list.goToPage(4);
      slow.resolve({ items: items(3, 9), total: 15 });
      await first;

      expect(list.pageIndex()).toBe(4);
      expect(list.items()).toEqual(items(3, 12));
    });

    it('should move back when the total shrank under the requested page', async () => {
      let total = 9;
      const fetch = jasmine.createSpy('fetch').and.callFake((query: PageQuery) => Promise.resolve({
        items: items(Math.max(Math.min(query.limit, total - query.offset), 0), query.offset),
        total
      }));
      const list = new PaginatedList<string>({ fetch, pageSize: PAGE_SIZE });
      await list.reset();

      total = 3;
      await list.goToPage(2);
      await flush();

      expect(list.total()).toBe(3);
      expect(list.pageIndex()).toBe(0);
      expect(list.items()).toEqual(items(3));
    });

    it('should clamp page numbers to the existing pages', async () => {
      const list = new PaginatedList<string>({ fetch: source(7, () => ({ total: 7 })), pageSize: PAGE_SIZE });
      await list.reset();

      await list.goToPage(99);

      expect(list.pageIndex()).toBe(2);
    });
  });

  describe('shared behaviour', () => {
    it('should enrich each fetched page once, including prefetched pages', async () => {
      const enrich = jasmine.createSpy('enrich').and.callFake(async (page: string[]) => page.map(item => `${item}!`));
      const list = new PaginatedList<string>({ fetch: source(7, () => ({ total: 7 })), pageSize: PAGE_SIZE, enrich });

      await list.reset();
      await flush();
      await list.nextPage();
      await flush();

      expect(list.items()).toEqual(['item-3!', 'item-4!', 'item-5!']);
      expect(enrich.calls.allArgs().map(([page]) => page[0])).toEqual(['item-0', 'item-3', 'item-6']);
    });

    it('should ignore responses of a previous query after a reset', async () => {
      const stale = deferred<PageResult<string>>();
      const fetch = jasmine.createSpy('fetch').and.returnValues(
        stale.promise,
        Promise.resolve({ items: ['fresh'], total: 1 })
      );
      const list = new PaginatedList<string>({ fetch, pageSize: PAGE_SIZE });

      const first = list.reset();
      await list.reset();
      stale.resolve({ items: ['stale'], total: 1 });
      await first;

      expect(list.items()).toEqual(['fresh']);
    });

    it('should notify every change of the visible items', async () => {
      const onChange = jasmine.createSpy('onChange');
      const list = new PaginatedList<string>({ fetch: source(7, () => ({ total: 7 })), pageSize: PAGE_SIZE, onChange });

      await list.reset();
      await list.nextPage();

      expect(onChange).toHaveBeenCalledTimes(2);
    });

    it('should leave the list empty when the first page fails', async () => {
      spyOn(console, 'error');
      const list = new PaginatedList<string>({
        fetch: () => Promise.reject(new Error('down')),
        pageSize: PAGE_SIZE
      });

      await list.reset();

      expect(list.items()).toEqual([]);
      expect(list.loading()).toBeFalse();
    });

    it('should restore a numbered snapshot without fetching the visible page', async () => {
      const original = new PaginatedList<string>({ fetch: source(9, () => ({ total: 9 })), pageSize: PAGE_SIZE });
      await original.reset();
      await original.nextPage();

      const fetch = source(9, () => ({ total: 9 }));
      const restored = new PaginatedList<string>({ fetch, pageSize: PAGE_SIZE });
      restored.restore(original.snapshot());
      await flush();

      expect(restored.mode()).toBe('numbered');
      expect(restored.pageIndex()).toBe(1);
      expect(restored.items()).toEqual(items(3, 3));
      // Only the next page is prefetched.
      expect(fetch.calls.allArgs().map(([q]) => q.offset)).toEqual([6]);
    });

    it('should restore a load more snapshot and continue from it', async () => {
      const original = new PaginatedList<string>({ fetch: source(9), pageSize: PAGE_SIZE });
      await original.reset();
      await flush();
      await original.loadMore();

      const restored = new PaginatedList<string>({ fetch: source(9), pageSize: PAGE_SIZE });
      restored.restore(original.snapshot());
      await flush();
      await restored.loadMore();

      expect(restored.items()).toEqual(items(9));
    });

    it('clear should drop the items and ignore pending requests', async () => {
      const pending = deferred<PageResult<string>>();
      const list = new PaginatedList<string>({ fetch: () => pending.promise, pageSize: PAGE_SIZE });

      const loading = list.reset();
      list.clear();
      pending.resolve({ items: ['late'], total: 1 });
      await loading;

      expect(list.items()).toEqual([]);
      expect(list.loading()).toBeFalse();
    });
  });
});

describe('readTotalCount', () => {
  it('should read a valid X-Total-Count', () => {
    expect(readTotalCount(new HttpHeaders({ 'X-Total-Count': '42' }))).toBe(42);
    expect(readTotalCount(new HttpHeaders({ 'x-total-count': '0' }))).toBe(0);
  });

  it('should return undefined for a missing or invalid header', () => {
    expect(readTotalCount(new HttpHeaders())).toBeUndefined();
    expect(readTotalCount(null)).toBeUndefined();
    expect(readTotalCount(new HttpHeaders({ 'X-Total-Count': '' }))).toBeUndefined();
    expect(readTotalCount(new HttpHeaders({ 'X-Total-Count': 'abc' }))).toBeUndefined();
    expect(readTotalCount(new HttpHeaders({ 'X-Total-Count': '-1' }))).toBeUndefined();
    expect(readTotalCount(new HttpHeaders({ 'X-Total-Count': '2.5' }))).toBeUndefined();
  });
});
