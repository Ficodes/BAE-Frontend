import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { RouterTestingModule } from '@angular/router/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';

import { UserProfileComponent } from './user-profile.component';
import { environment } from 'src/environments/environment';

describe('UserProfileComponent', () => {
  let component: UserProfileComponent;
  let fixture: ComponentFixture<UserProfileComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      schemas: [NO_ERRORS_SCHEMA],
      declarations: [UserProfileComponent],
      imports: [HttpClientTestingModule, RouterTestingModule, TranslateModule.forRoot()]
    })
    .compileComponents();
    
    fixture = TestBed.createComponent(UserProfileComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('sovereignty assessment', () => {
    const initial = environment.SOVEREIGNTY_ASSESSMENT_ENABLED;
    afterEach(() => environment.SOVEREIGNTY_ASSESSMENT_ENABLED = initial);

    const navEntry = () => fixture.nativeElement.querySelector('[data-cy="profileNavSovereignty"]');

    it('hides the menu entry and the page while the feature is disabled', () => {
      environment.SOVEREIGNTY_ASSESSMENT_ENABLED = false;
      component.isProvider = true;
      component.show_sovereignty = true;
      fixture.detectChanges();

      expect(navEntry()).toBeNull();
      expect(fixture.nativeElement.querySelector('sovereignty-info')).toBeNull();
    });

    it('shows the menu entry for providers when the feature is enabled', () => {
      environment.SOVEREIGNTY_ASSESSMENT_ENABLED = true;
      component.isProvider = true;
      fixture.detectChanges();

      expect(navEntry()).not.toBeNull();
    });
  });
});
