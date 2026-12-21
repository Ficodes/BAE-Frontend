import { HttpHeaders } from '@angular/common/http';
import { computed, signal } from '@angular/core';

export const TOTAL_COUNT_HEADER = 'X-Total-Count';

/** One page returned by a list endpoint. */
export interface PageResult<T> {
  items: T[];
  /** Total number of matching items (X-Total-Count). Undefined when the API does not send it. */
  total?: number;
  /** Continuation cursor of filtered pagination. When the first page has one, the total cannot be trusted. */
  cursor?: string | null;
  /** Explicit "there are more items" flag, for sources that know better than the item count. */
  hasMore?: boolean;
}

export interface PageQuery {
  offset: number;
  limit: number;
  cursor: string | null;
}

/**
 * 'numbered': the first page had a total and no cursor, so pages replace each other.
 * 'loadMore': no total, or a cursor; pages are accumulated.
 */
export type PagerMode = 'numbered' | 'loadMore';

export interface PaginatedListOptions<T> {
  fetch: (query: PageQuery) => Promise<PageResult<T>>;
  pageSize: number;
  /** Extra per-item loading (details, prices...). Runs once per fetched page, including prefetched ones. */
  enrich?: (items: T[]) => Promise<T[]>;
  /** Called every time the visible items change. */
  onChange?: () => void;
  /** Numbered mode: how many pages are kept in memory. */
  maxCachedPages?: number;
}

export interface PaginatedListSnapshot<T> {
  mode: PagerMode;
  items: T[];
  total: number | null;
  pageIndex: number;
  nextOffset: number;
  cursor: string | null;
  hasMore: boolean;
}

/** Reads X-Total-Count. Returns undefined when it is missing or not a valid count. */
export function readTotalCount(headers: HttpHeaders | null | undefined): number | undefined {
  const raw = headers?.get(TOTAL_COUNT_HEADER);
  if (raw == null || raw.trim() === '') return undefined;
  const value = Number(raw);
  return Number.isInteger(value) && value >= 0 ? value : undefined;
}

interface LoadedPage<T> {
  items: T[];
  total?: number;
  cursor: string | null;
  /** Whether the source may have items after this page. */
  mightHaveMore: boolean;
  /** Order in which the response arrived; tells which total is the most recent. */
  seq: number;
}

interface CachedPage<T> {
  promise: Promise<LoadedPage<T>>;
  result?: LoadedPage<T>;
}

interface PendingPrefetch<T> {
  offset: number;
  cursor: string | null;
  /** Resolves to null when the request failed. */
  promise: Promise<LoadedPage<T> | null>;
}

/**
 * List state shared by the pager component and the page that renders the items.
 *
 * The first response after reset() decides the mode: numbered pages when it carries
 * X-Total-Count and no cursor, Load More otherwise. The next page is always prefetched,
 * so moving forward shows already loaded (and enriched) items.
 */
export class PaginatedList<T> {
  readonly items = signal<T[]>([]);
  readonly mode = signal<PagerMode>('loadMore');
  /** Numbered mode only: in Load More mode the total is missing or cannot be trusted. */
  readonly total = signal<number | null>(null);
  readonly pageIndex = signal(0);
  /** First page after a reset. */
  readonly loading = signal(false);
  /** Waiting for a Load More click or a page change that was not prefetched. */
  readonly loadingMore = signal(false);
  /** Load More mode: another page can be appended. */
  readonly hasMore = signal(false);

  readonly totalPages = computed(() => {
    const total = this.total();
    return total == null ? 0 : Math.ceil(total / this.pageSize);
  });
  readonly hasPrevious = computed(() => this.mode() === 'numbered' && this.pageIndex() > 0);
  readonly hasNext = computed(() => this.mode() === 'numbered' && this.pageIndex() < this.totalPages() - 1);

  readonly pageSize: number;

  private readonly options: PaginatedListOptions<T>;
  private readonly maxCachedPages: number;
  private version = 0;
  private navigation = 0;
  private fetchSeq = 0;
  /** seq of the page that set the current total. */
  private totalSeq = 0;

  // Load More state
  private nextOffset = 0;
  private cursor: string | null = null;
  private prefetched: PendingPrefetch<T> | null = null;

  // Numbered state
  private pages = new Map<number, CachedPage<T>>();

  constructor(options: PaginatedListOptions<T>) {
    if (!(options.pageSize > 0)) {
      throw new Error('PaginatedList: pageSize must be a positive number');
    }
    this.options = options;
    this.pageSize = options.pageSize;
    this.maxCachedPages = Math.max(options.maxCachedPages ?? 5, 2);
  }

  /** Drops all items and pending requests without loading anything. */
  clear(): void {
    this.version++;
    this.navigation++;
    this.pages.clear();
    this.prefetched = null;
    this.totalSeq = 0;
    this.nextOffset = 0;
    this.cursor = null;
    this.items.set([]);
    this.total.set(null);
    this.pageIndex.set(0);
    this.hasMore.set(false);
    this.mode.set('loadMore');
    this.loading.set(false);
    this.loadingMore.set(false);
  }

  /** Loads the first page and decides the mode. Call it whenever the query changes. */
  async reset(): Promise<void> {
    this.clear();
    const version = this.version;
    this.loading.set(true);

    try {
      const first = await this.fetchPage(0, null);
      if (version !== this.version) return;

      if (first.total != null && !first.cursor) {
        this.mode.set('numbered');
        this.pages.set(0, { promise: Promise.resolve(first), result: first });
        this.showPage(0, first);
      } else {
        this.mode.set('loadMore');
        this.items.set(first.items);
        this.armLoadMore(first, 0, version);
        this.notifyChange();
      }
    } catch (err) {
      if (version === this.version) {
        console.error('Error loading the first page:', err);
        this.notifyChange();
      }
    } finally {
      if (version === this.version) this.loading.set(false);
    }
  }

  /** Load More mode: appends the prefetched page and prefetches the following one. */
  async loadMore(): Promise<void> {
    const pending = this.prefetched;
    if (this.mode() !== 'loadMore' || !this.hasMore() || this.loading() || this.loadingMore() || !pending) return;

    const version = this.version;
    this.loadingMore.set(true);
    try {
      let page = await pending.promise;
      if (version !== this.version) return;
      if (!page) {
        // The prefetch failed: try once more now that the user asked for it.
        page = await this.fetchPage(pending.offset, pending.cursor);
        if (version !== this.version) return;
      }

      this.prefetched = null;
      if (page.items.length === 0) {
        this.hasMore.set(false);
        return;
      }
      this.items.set([...this.items(), ...page.items]);
      this.armLoadMore(page, pending.offset, version);
      this.notifyChange();
    } catch (err) {
      if (version === this.version) console.error('Error loading more items:', err);
    } finally {
      if (version === this.version) this.loadingMore.set(false);
    }
  }

  /** Numbered mode: shows a page (0-based), from the cache when it was already loaded. */
  async goToPage(index: number): Promise<void> {
    if (this.mode() !== 'numbered' || this.loading()) return;

    const target = Math.min(Math.max(Math.trunc(index), 0), Math.max(this.totalPages() - 1, 0));
    if (target === this.pageIndex() && !this.loadingMore()) return;

    const version = this.version;
    const navigation = ++this.navigation;
    const entry = this.pageEntry(target);
    this.loadingMore.set(!entry.result);

    try {
      const page = await entry.promise;
      if (version !== this.version || navigation !== this.navigation) return;
      this.showPage(target, page);
    } catch (err) {
      if (version === this.version && navigation === this.navigation) {
        console.error(`Error loading page ${target + 1}:`, err);
      }
    } finally {
      if (version === this.version && navigation === this.navigation) this.loadingMore.set(false);
    }
  }

  nextPage(): Promise<void> {
    return this.goToPage(this.pageIndex() + 1);
  }

  previousPage(): Promise<void> {
    return this.goToPage(this.pageIndex() - 1);
  }

  /** State to keep when the user leaves the page and comes back. */
  snapshot(): PaginatedListSnapshot<T> {
    return {
      mode: this.mode(),
      items: this.items(),
      total: this.total(),
      pageIndex: this.pageIndex(),
      nextOffset: this.nextOffset,
      cursor: this.cursor,
      hasMore: this.hasMore()
    };
  }

  /** Restores a snapshot() without reloading the visible items, then prefetches the next page again. */
  restore(snapshot: PaginatedListSnapshot<T>): void {
    this.clear();
    const version = this.version;

    this.mode.set(snapshot.mode);
    this.items.set(snapshot.items);
    this.total.set(snapshot.total);
    this.pageIndex.set(snapshot.pageIndex);
    this.nextOffset = snapshot.nextOffset;
    this.cursor = snapshot.cursor;

    if (snapshot.mode === 'numbered') {
      const page: LoadedPage<T> = {
        items: snapshot.items,
        total: snapshot.total ?? undefined,
        cursor: null,
        mightHaveMore: false,
        seq: 0
      };
      this.pages.set(snapshot.pageIndex, { promise: Promise.resolve(page), result: page });
      this.prefetchPage(snapshot.pageIndex + 1);
    } else {
      this.hasMore.set(snapshot.hasMore);
      if (snapshot.hasMore) this.prefetchNext(version);
    }
  }

  private async fetchPage(offset: number, cursor: string | null): Promise<LoadedPage<T>> {
    const result = await this.options.fetch({ offset, limit: this.pageSize, cursor });
    const raw = Array.isArray(result?.items) ? result.items : [];
    const items = this.options.enrich && raw.length > 0 ? await this.options.enrich(raw) : raw;
    const total = result?.total ?? undefined;

    let mightHaveMore: boolean;
    if (result?.hasMore !== undefined) {
      mightHaveMore = result.hasMore;
    } else if (total != null) {
      mightHaveMore = offset + this.pageSize < total;
    } else {
      mightHaveMore = raw.length >= this.pageSize;
    }

    return { items, total, cursor: result?.cursor ?? null, mightHaveMore, seq: ++this.fetchSeq };
  }

  // ----- Load More -----

  private armLoadMore(page: LoadedPage<T>, offset: number, version: number): void {
    this.nextOffset = offset + this.pageSize;
    this.cursor = page.cursor;
    this.hasMore.set(page.mightHaveMore);
    if (page.mightHaveMore) this.prefetchNext(version);
  }

  private prefetchNext(version: number): void {
    const offset = this.nextOffset;
    const cursor = this.cursor;
    const promise = this.fetchPage(offset, cursor).catch(err => {
      console.warn('Error prefetching the next page:', err);
      return null;
    });
    const pending: PendingPrefetch<T> = { offset, cursor, promise };
    this.prefetched = pending;

    promise.then(page => {
      if (version !== this.version || this.prefetched !== pending) return;
      if (page && page.items.length === 0) this.hasMore.set(false);
    });
  }

  // ----- Numbered -----

  private showPage(index: number, page: LoadedPage<T>): void {
    // Cached pages can carry an older total; only a more recent response updates it.
    if (page.total != null && page.seq >= this.totalSeq) {
      if (this.total() != null && page.total !== this.total()) {
        // Items were added or removed: the other cached pages may have shifted.
        for (const key of [...this.pages.keys()]) {
          if (key !== index) this.pages.delete(key);
        }
      }
      this.total.set(page.total);
      this.totalSeq = page.seq;
    }
    const lastIndex = Math.max(this.totalPages() - 1, 0);

    // The total shrank under this page: move to the new last page.
    if (page.items.length === 0 && index > 0) {
      this.pages.delete(index);
      void this.goToPage(Math.min(index - 1, lastIndex));
      return;
    }

    this.pageIndex.set(index);
    this.items.set(page.items);
    this.prefetchPage(index + 1);
    this.trimCache(index);
    this.notifyChange();
  }

  private pageEntry(index: number): CachedPage<T> {
    const cached = this.pages.get(index);
    if (cached) return cached;

    const entry: CachedPage<T> = { promise: this.fetchPage(index * this.pageSize, null) };
    entry.promise.then(
      page => { entry.result = page; },
      () => { if (this.pages.get(index) === entry) this.pages.delete(index); }
    );
    this.pages.set(index, entry);
    return entry;
  }

  private prefetchPage(index: number): void {
    if (index < this.totalPages() && !this.pages.has(index)) {
      this.pageEntry(index).promise.catch(err => console.warn(`Error prefetching page ${index + 1}:`, err));
    }
  }

  private trimCache(current: number): void {
    while (this.pages.size > this.maxCachedPages) {
      let farthest = -1;
      for (const key of this.pages.keys()) {
        if (key === current || key === current + 1) continue;
        if (farthest === -1 || Math.abs(key - current) > Math.abs(farthest - current)) farthest = key;
      }
      if (farthest === -1) return;
      this.pages.delete(farthest);
    }
  }

  private notifyChange(): void {
    this.options.onChange?.();
  }
}
