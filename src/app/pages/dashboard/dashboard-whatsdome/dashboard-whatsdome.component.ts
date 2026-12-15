import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { IconComponent } from 'src/app/shared/icon/icon.component';

@Component({
  selector: 'app-dashboard-whatsdome',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './dashboard-whatsdome.component.html',
  styleUrls: ['./dashboard-whatsdome.component.css'],
  imports: [IconComponent, TranslateModule],
})
export class DashboardWhatsDome {
  'puzzle' = 'puzzle';
  'clipboard' = 'clipboard-check';
}
