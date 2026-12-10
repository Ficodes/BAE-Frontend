import { Component, input } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { IconComponent } from 'src/app/shared/icon/icon.component';

type ProcureStep = {
  number: number;
  textKey: string;
  icon: any;
};

@Component({
  selector: "app-landing-page-providers-procure",
  standalone: true,
  imports: [TranslateModule, IconComponent],
  templateUrl: "./landing-providers-procure.component.html",
  styleUrl: "./landing-providers-procure.component.css"
})
export class LandingPageProvidersProcureComponent {
  url = input.required<string>();

  steps: ProcureStep[] = [
    {
      number: 1,
      textKey: 'LANDINGPAGE.providers.procureSteps.steps.step1',
      icon: 'user'
    },
    {
      number: 2,
      textKey: 'LANDINGPAGE.providers.procureSteps.steps.step2',
      icon: 'search'
    },
    {
      number: 3,
      textKey: 'LANDINGPAGE.providers.procureSteps.steps.step3',
      icon: 'shopping-bag'
    },
    {
      number: 4,
      textKey: 'LANDINGPAGE.providers.procureSteps.steps.step4',
      icon: 'heart-handshake'
    }
  ];
}
