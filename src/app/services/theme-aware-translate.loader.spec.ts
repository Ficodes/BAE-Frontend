import { TestBed } from '@angular/core/testing';
import { HttpClient } from '@angular/common/http';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { BehaviorSubject } from 'rxjs';
import { ThemeAwareTranslateLoader } from './theme-aware-translate.loader';
import { ThemeService } from './theme.service';

describe('ThemeAwareTranslateLoader', () => {
  let httpMock: HttpTestingController;
  let theme$: BehaviorSubject<any>;
  let loader: ThemeAwareTranslateLoader;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule] });
    httpMock = TestBed.inject(HttpTestingController);
    theme$ = new BehaviorSubject<any>(null);
    loader = new ThemeAwareTranslateLoader(
      TestBed.inject(HttpClient),
      { currentTheme$: theme$.asObservable() } as unknown as ThemeService
    );
  });

  afterEach(() => httpMock.verify());

  it('should wait for the theme before requesting any file', () => {
    let result: any;
    loader.getTranslation('en').subscribe((translations: any) => result = translations);

    httpMock.expectNone(() => true);

    theme$.next({ name: 'DOME' });
    httpMock.expectOne('assets/i18n/en.json').flush({ CATALOGS: { _results: 'results', _hero_title_1: 'base' } });
    httpMock.expectOne('assets/i18n/themes/en-DOME.json').flush({ CATALOGS: { _hero_title_1: 'Find the ' } });

    expect(result).toEqual({ CATALOGS: { _results: 'results', _hero_title_1: 'Find the ' } });
  });

  it('should use only the base file when the theme has no translations', () => {
    theme$.next({ name: 'BAE' });
    let result: any;
    loader.getTranslation('es').subscribe((translations: any) => result = translations);

    httpMock.expectOne('assets/i18n/es.json').flush({ COMMON: { _loading: 'Loading...' } });
    httpMock.expectOne('assets/i18n/themes/es-BAE.json').flush('Not found', { status: 404, statusText: 'Not Found' });

    expect(result).toEqual({ COMMON: { _loading: 'Loading...' } });
  });
});
