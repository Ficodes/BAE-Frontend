import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

export interface Notification {
  type: 'success' | 'error' | 'info';
  message: string;
  position?: 'top-right' | 'below-header';
}

@Injectable({
  providedIn: 'root'
})
export class NotificationService {
  readonly durationMs = 3000;
  private dismissTimer?: ReturnType<typeof setTimeout>;
  private notificationSubject = new BehaviorSubject<Notification | null>(null);
  notification$ = this.notificationSubject.asObservable();

  showSuccess(message: string) {
    this.show({ type: 'success', message });
  }

  showError(message: string, position: Notification['position'] = 'top-right') {
    this.show({ type: 'error', message, position });
  }

  showInfo(message: string) {
    this.show({ type: 'info', message });
  }

  private show(notification: Notification) {
    clearTimeout(this.dismissTimer);
    this.notificationSubject.next(notification);
    this.dismissTimer = setTimeout(() => this.clear(), this.durationMs);
  }

  clear() {
    this.notificationSubject.next(null);
  }
}
