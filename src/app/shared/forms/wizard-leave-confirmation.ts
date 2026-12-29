import { finalize, Observable, Subject, take } from 'rxjs';

/** The same modal can return to a list or answer an Angular route guard. */
export abstract class WizardLeaveConfirmation {
  loading = false;
  showLeaveModal = false;
  private pendingNavigation?: Subject<boolean>;

  abstract hasUnsavedChanges(): boolean;
  abstract goBack(): void;

  onBackClick(): void {
    if (this.loading) return;
    if (this.hasUnsavedChanges()) {
      this.showLeaveModal = true;
    } else {
      this.goBack();
    }
  }

  canDeactivate(): boolean | Observable<boolean> {
    if (this.loading) return false;
    if (!this.hasUnsavedChanges()) return true;

    this.showLeaveModal = true;
    const decision = new Subject<boolean>();
    this.pendingNavigation = decision;
    return decision.pipe(
      take(1),
      // The router also unsubscribes when another navigation supersedes this one.
      finalize(() => {
        if (this.pendingNavigation === decision) {
          this.pendingNavigation = undefined;
          this.showLeaveModal = false;
        }
      })
    );
  }

  cancelLeave(): void {
    this.showLeaveModal = false;
    this.pendingNavigation?.next(false);
  }

  discardLeave(): void {
    this.showLeaveModal = false;
    if (!this.completeRouteLeave()) this.goBack();
  }

  /** After discard or a successful save, let the router continue to its original target. */
  protected completeRouteLeave(): boolean {
    if (!this.pendingNavigation) return false;
    this.pendingNavigation.next(true);
    return true;
  }
}
