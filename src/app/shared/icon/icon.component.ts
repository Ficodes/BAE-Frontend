import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { APP_ICONS, AppIconName } from './icons';

/** The app's icon: an inline SVG from the Tabler Icons registry in icons.ts. It is sized by the font size of
 * its context (see `app-icon` in styles.css), so `text-xl`, `text-2xl`... on the tag set its size, and
 * coloured by the text colour (`currentColor`). It is decorative (`aria-hidden`). */
@Component({
  selector: 'app-icon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    focusable="false"
    [innerHTML]="markup"
  ></svg>`
})
export class IconComponent {
  /** A registered Tabler icon name, e.g. `'rocket'`. */
  @Input({ required: true }) name!: AppIconName;

  constructor(private readonly sanitizer: DomSanitizer) {}

  // The markup comes from the build-time registry, never from user input, so it is safe to trust.
  get markup(): SafeHtml {
    return this.sanitizer.bypassSecurityTrustHtml(APP_ICONS[this.name] ?? '');
  }
}
