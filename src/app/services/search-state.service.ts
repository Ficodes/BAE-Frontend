import { Injectable } from '@angular/core';
import { PaginatedListSnapshot } from '../models/paginated-list';

/** Search results kept while the user opens an offering and comes back. */
@Injectable({ providedIn: 'root' })
export class SearchStateService {
  pager: PaginatedListSnapshot<any> | null = null;
  keywords: string | undefined = undefined;

  hasState(): boolean {
    return (this.pager?.items.length ?? 0) > 0;
  }

  save(state: Partial<Pick<SearchStateService, 'pager' | 'keywords'>>) {
    Object.assign(this, state);
  }

  clear() {
    this.pager = null;
    this.keywords = undefined;
  }
}
