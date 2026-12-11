import { NgClass } from '@angular/common';
import { Component } from '@angular/core';
import { environment } from 'src/environments/environment';
import { TranslateModule } from '@ngx-translate/core';
import { IconComponent } from 'src/app/shared/icon/icon.component';

@Component({
  selector: 'app-about-dome',
  standalone: true,
  imports: [
    NgClass,
    IconComponent,
    TranslateModule
  ],
  templateUrl: './about-dome.component.html',
  styleUrl: './about-dome.component.css'
})
export class AboutDomeComponent {
  domePublish: string = environment.DOME_PUBLISH_LINK
}
