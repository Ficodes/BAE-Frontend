import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NotificationService } from '../../services/notification.service';

@Component({
  selector: 'app-notification',
  standalone: true,
  imports: [CommonModule],
  styles: [`
    @keyframes countdown {
      to { stroke-dashoffset: 100; }
    }

    @media (prefers-reduced-motion: no-preference) {
      .countdown { animation: countdown linear forwards; }
    }
  `],
  template: `
    <div
      *ngIf="notificationService.notification$ | async as notification"
      [attr.role]="notification.type === 'error' ? 'alert' : 'status'"
      [ngClass]="{
        'top-4 right-4': notification.position !== 'below-header',
        'top-[104px] inset-x-4 mx-auto w-fit max-w-[calc(100%_-_2rem)] flex items-center gap-2.5 text-center': notification.position === 'below-header',
        'bg-green-100 text-green-800': notification.type === 'success',
        'bg-red-100 text-red-800': notification.type === 'error',
        'bg-blue-100 text-blue-800': notification.type === 'info'
      }"
      class="fixed z-[200] p-4 rounded-lg shadow-lg transition-all duration-300 ease-in-out"
    >
      <svg *ngIf="notification.position === 'below-header'" data-cy="notification-countdown"
        class="shrink-0" width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="2" opacity="0.2" />
        <circle class="countdown" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="2"
          transform="rotate(-90 12 12)" pathLength="100" stroke-dasharray="100"
          [style.animation-duration.ms]="notificationService.durationMs" />
        <circle cx="12" cy="8" r="1.25" fill="currentColor" />
        <path d="M12 12v4" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
      </svg>
      {{ notification.message }}
    </div>
  `
})
export class NotificationComponent implements OnInit {
  constructor(public notificationService: NotificationService) {}

  ngOnInit() {}
}
