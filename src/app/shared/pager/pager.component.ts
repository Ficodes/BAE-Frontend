import { Component, Input } from '@angular/core';
import { NgClass } from '@angular/common';
import { TranslateModule } from '@ngx-translate/core';
import { PaginatedList } from 'src/app/models/paginated-list';

export type PagerItem = number | 'gap';

/**
 * Pagination controls for a PaginatedList: page numbers when the list knows its total,
 * a Load More button otherwise. The page renders the items itself from list.items().
 */
@Component({
  selector: 'app-pager',
  standalone: true,
  imports: [TranslateModule, NgClass],
  templateUrl: './pager.component.html'
})
export class PagerComponent {
  @Input({ required: true }) list!: PaginatedList<any>;
  /** Element scrolled to after a numbered page change, usually the list container. */
  @Input() scrollTarget?: HTMLElement;
  /** Space left above scrollTarget, so it is not hidden under the fixed header. */
  @Input() scrollOffset = 120;

  get pageItems(): PagerItem[] {
    return buildPagerItems(this.list.pageIndex(), this.list.totalPages());
  }

  loadMore(): Promise<void> {
    return this.list.loadMore();
  }

  async goTo(index: number): Promise<void> {
    if (index === this.list.pageIndex()) return;
    await this.list.goToPage(index);
    this.scrollToTarget();
  }

  async previous(): Promise<void> {
    if (!this.list.hasPrevious()) return;
    await this.goTo(this.list.pageIndex() - 1);
  }

  async next(): Promise<void> {
    if (!this.list.hasNext()) return;
    await this.goTo(this.list.pageIndex() + 1);
  }

  private scrollToTarget(): void {
    const target = this.scrollTarget;
    if (!target || typeof window === 'undefined') return;
    const top = target.getBoundingClientRect().top + window.scrollY - this.scrollOffset;
    if (top < window.scrollY) {
      window.scrollTo({ top: Math.max(top, 0), behavior: 'smooth' });
    }
  }
}

/**
 * Page buttons to show (0-based), with 'gap' for skipped ranges: always the first and last
 * page plus the neighbours of the current one, e.g. 1 … 4 5 6 … 20.
 */
export function buildPagerItems(current: number, totalPages: number): PagerItem[] {
  if (totalPages <= 0) return [];
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i);

  const last = totalPages - 1;
  const pages = new Set<number>([0, last, current - 1, current, current + 1]);
  if (current <= 3) [1, 2, 3, 4].forEach(p => pages.add(p));
  if (current >= last - 3) [last - 4, last - 3, last - 2, last - 1].forEach(p => pages.add(p));

  const sorted = [...pages].filter(p => p >= 0 && p <= last).sort((a, b) => a - b);
  const items: PagerItem[] = [];
  sorted.forEach((page, i) => {
    if (i > 0 && page - sorted[i - 1] > 1) items.push('gap');
    items.push(page);
  });
  return items;
}
