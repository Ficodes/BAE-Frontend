import { Component, Input, OnInit, ViewChild } from '@angular/core';
import moment from 'moment';
import { LoginInfo } from 'src/app/models/interfaces';
import { LocalStorageService } from 'src/app/services/local-storage.service';
import { OfferComponent } from 'src/app/shared/forms/offer/offer.component';

/** Offer edition: hosts the offer form and its preview (also the mandatory final preview). */
@Component({
  selector: 'update-offer',
  templateUrl: './update-offer.component.html',
  styleUrl: './update-offer.component.css'
})
export class UpdateOfferComponent implements OnInit {
  @Input() offer: any;
  partyId: any = '';

  showPreviewModal: boolean = false;
  previewProductOff: any = null;
  previewTab: 'details' | 'card' = 'details';
  /** The preview was opened from the last step, so it offers saving and publishing. */
  confirmPublishMode: boolean = false;

  @ViewChild('offerForm') offerForm?: OfferComponent;

  constructor(private localStorage: LocalStorageService) {}

  ngOnInit() {
    this.initPartyInfo();
  }

  initPartyInfo() {
    const aux = this.localStorage.getObject('login_items') as LoginInfo;
    if (JSON.stringify(aux) != '{}' && (((aux.expire - moment().unix()) - 4) > 0)) {
      if (aux.logged_as == aux.id) {
        this.partyId = aux.partyId;
      } else {
        const loggedOrg = aux.organizations.find((element: { id: any; }) => element.id == aux.logged_as);
        this.partyId = loggedOrg?.partyId;
      }
    }
  }

  onPreviewRequested(productOff: any): void {
    this.openPreview(productOff, false);
  }

  onPublishRequested(productOff: any): void {
    this.openPreview(productOff, true);
  }

  /** Stores the offer without publishing it (or saves the changes of a published offer). */
  saveDraft(): void {
    this.closePreviewModal();
    void this.offerForm?.saveFromPreview(false);
  }

  /** Stores the offer and publishes it, when the launch check allows it. */
  publish(): void {
    if (!this.offerForm?.launchCheck?.canPublish) return;
    this.closePreviewModal();
    void this.offerForm?.saveFromPreview(true);
  }

  closePreviewModal(): void {
    this.showPreviewModal = false;
    this.confirmPublishMode = false;
  }

  private openPreview(productOff: any, confirmPublishMode: boolean): void {
    this.previewProductOff = productOff;
    this.previewTab = 'details';
    this.confirmPublishMode = confirmPublishMode;
    this.showPreviewModal = true;
  }
}
