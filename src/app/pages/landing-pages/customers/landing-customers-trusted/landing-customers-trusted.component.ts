import { Component } from "@angular/core";
import { TranslateModule } from '@ngx-translate/core';
import { IconComponent } from 'src/app/shared/icon/icon.component';
import { AppIconName } from 'src/app/shared/icon/icons';

type ValueItem = {
  key: string;
};

type InfoCard = {
  titleKey: string;
  descKey: string;
  icon: AppIconName;
};

@Component({
  selector: "app-landing-customers-trusted",
  standalone: true,
  imports: [TranslateModule, IconComponent],
  templateUrl: "./landing-customers-trusted.component.html",
  styleUrl: "./landing-customers-trusted.component.css"
})
export class LandingCustomersTrustedComponent {

  values: ValueItem[] = [
    { key: "LANDINGPAGE.customers.trusted.values.trustStandardised" },
    { key: "LANDINGPAGE.customers.trusted.values.evidenceVisible" },
    { key: "LANDINGPAGE.customers.trusted.values.comparisonSimplified" },
  ];

  leftCards: InfoCard[] = [
    {
      titleKey: "LANDINGPAGE.customers.trusted.cards.verifiedServices.title",
      descKey: "LANDINGPAGE.customers.trusted.cards.verifiedServices.desc",
      icon: 'layout-grid',
    },
    {
      titleKey: "LANDINGPAGE.customers.trusted.cards.trustIndicators.title",
      descKey: "LANDINGPAGE.customers.trusted.cards.trustIndicators.desc",
      icon: 'thumb-up',
    },
  ];

  rightCards: InfoCard[] = [
    {
      titleKey: "LANDINGPAGE.customers.trusted.cards.documentation.title",
      descKey: "LANDINGPAGE.customers.trusted.cards.documentation.desc",
      icon: 'file-text',
    },
    {
      titleKey: "LANDINGPAGE.customers.trusted.cards.crossBorderAccess.title",
      descKey: "LANDINGPAGE.customers.trusted.cards.crossBorderAccess.desc",
      icon: 'world',
    },
  ];
}
