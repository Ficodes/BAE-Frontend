import { ChangeDetectorRef, Component, HostListener, OnDestroy, OnInit, Type } from '@angular/core';
import { FormControl } from '@angular/forms';
import { Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { PageQuery, PageResult, PaginatedList } from 'src/app/models/paginated-list';
import { ThemeService } from 'src/app/services/theme.service';
import { CatalogsPageConfig } from 'src/app/themes';
import { environment } from 'src/environments/environment';
import { CataloguesDirectorySourceFactory } from './catalogues-directory-source.factory';
import { CataloguesDirectoryCard, CataloguesDirectorySource } from './catalogues-directory.model';

@Component({
  selector: 'app-catalogs',
  templateUrl: './catalogs.component.html',
  styleUrl: './catalogs.component.css'
})
export class CatalogsComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  private directorySource: CataloguesDirectorySource;
  readonly CATALOG_LIMIT = 12;
  readonly pager = new PaginatedList<CataloguesDirectoryCard>({
    pageSize: this.CATALOG_LIMIT,
    fetch: query => this.loadDirectoryPage(query)
  });
  filter: string | undefined;
  searchField = new FormControl();
  searchEnabled = environment.SEARCH_ENABLED;

  viewMode: 'grid' | 'list' = 'grid';
  defaultCatalogLogoUrl = '';
  isDefaultLogo(logo: string | undefined): boolean { return !!logo && logo === this.defaultCatalogLogoUrl; }
  sortOption: 'recent' | 'name_asc' | 'name_desc' = 'recent';
  showSortDropdown = false;
  sortOptions: { value: 'recent' | 'name_asc' | 'name_desc'; label: string }[] = [
    { value: 'recent', label: 'CATALOGS._sort_recent' },
    { value: 'name_asc', label: 'CATALOGS._sort_name_asc' },
    { value: 'name_desc', label: 'CATALOGS._sort_name_desc' },
  ];
  marketplaceHomeUrl = '/search';
  catalogsHeaderComponent: Type<unknown> | null = null;

  get loading(): boolean { return this.pager.loading(); }
  get providers(): CataloguesDirectoryCard[] { return this.applySort(this.pager.items()); }
  get totalCount(): number { return this.pager.total() ?? this.pager.items().length; }

  get sortLabel() { return this.sortOptions.find(o => o.value === this.sortOption)?.label ?? ''; }
  get canSearchDirectory(): boolean { return this.searchEnabled; }

  constructor(
    private router: Router,
    private cdr: ChangeDetectorRef,
    private themeService: ThemeService,
    private directorySourceFactory: CataloguesDirectorySourceFactory
  ) {
    this.directorySource = this.directorySourceFactory.getSource();
  }

  ngOnInit() {
    this.themeService.currentTheme$
      .pipe(takeUntil(this.destroy$))
      .subscribe(theme => {
        this.marketplaceHomeUrl = theme?.links?.marketplaceHomeUrl || '/search';
        this.applyCatalogsTheme(theme?.catalogs);
      });

    this.getProviders();
    this.searchField.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(v => {
        if (this.canSearchDirectory && !v && this.filter !== undefined) {
          this.filter = undefined;
          this.getProviders();
        }
      });
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private applyCatalogsTheme(catalogsConfig: CatalogsPageConfig | undefined) {
    this.catalogsHeaderComponent = catalogsConfig?.sections?.header || null;
    const previousDefaultLogoUrl = this.defaultCatalogLogoUrl;
    this.defaultCatalogLogoUrl = catalogsConfig?.cards?.fallbackLogoUrl || '';

    if (previousDefaultLogoUrl !== this.defaultCatalogLogoUrl) {
      this.updateDefaultLogos(previousDefaultLogoUrl, this.defaultCatalogLogoUrl);
    }
  }

  private updateDefaultLogos(previousDefaultLogoUrl: string, nextDefaultLogoUrl: string) {
    const replaceDefaultLogo = (card: CataloguesDirectoryCard) => {
      if (!card.logo || card.logo === previousDefaultLogoUrl) {
        card.logo = nextDefaultLogoUrl;
      }
    };

    this.pager.items().forEach(replaceDefaultLogo);
  }

  getProviders(): Promise<void> {
    return this.pager.reset();
  }

  private async loadDirectoryPage(query: PageQuery): Promise<PageResult<CataloguesDirectoryCard>> {
    const page = await this.directorySource.loadPage({
      offset: query.offset,
      limit: query.limit,
      keyword: this.canSearchDirectory ? this.filter : undefined,
      continuationToken: query.cursor,
      fallbackLogoUrl: this.defaultCatalogLogoUrl
    });
    return {
      items: page.items,
      total: page.total,
      cursor: page.continuationToken,
      hasMore: page.hasMore
    };
  }

  private applySort(items: CataloguesDirectoryCard[]): CataloguesDirectoryCard[] {
    if (this.sortOption === 'name_asc') return [...items].sort((a, b) => a.name.localeCompare(b.name));
    if (this.sortOption === 'name_desc') return [...items].sort((a, b) => b.name.localeCompare(a.name));
    return items;
  }

  filterProviders() {
    const value = this.searchField.value?.trim();
    this.filter = this.canSearchDirectory ? value || undefined : undefined;
    this.getProviders();
  }

  toggleSortDropdown(e: Event) {
    e.stopPropagation();
    this.showSortDropdown = !this.showSortDropdown;
  }

  selectSort(v: 'recent' | 'name_asc' | 'name_desc', e: Event) {
    e.stopPropagation();
    this.sortOption = v;
    this.showSortDropdown = false;
    this.getProviders();
  }

  goToProvider(card: CataloguesDirectoryCard) {
    this.router.navigate(this.directorySource.routeFor(card));
  }

  @HostListener('document:click') onClick() {
    if (this.showSortDropdown) {
      this.showSortDropdown = false;
      this.cdr.detectChanges();
    }
  }

  hasLongWord(str: string | undefined, threshold = 20) {
    if (str) {
      return str.split(/\s+/).some(word => word.length > threshold);
    } else {
      return false
    }
  }
}
