import { Component, input } from "@angular/core";
import { TranslateModule } from '@ngx-translate/core';
import { IconComponent } from 'src/app/shared/icon/icon.component';

type ProcureStep = {
  key: string;
  icon: any;
};


@Component({
  selector: "app-landing-customers-procure-steps",
  standalone: true,
  imports: [TranslateModule, IconComponent],
  templateUrl: "./landing-customers-procure-steps.component.html",
  styleUrl: "./landing-customers-procure-steps.component.css"
})
export class LandingCustomersProcureStepsComponent {
  url = input.required<string>();

  steps: ProcureStep[] = [
    { key: 'step1', icon: 'user' },
    { key: 'step2', icon: 'search' },
    { key: 'step3', icon: 'shopping-bag' },
    { key: 'step4', icon: 'heart-handshake' }
  ];
}
