import {Component, OnDestroy, OnInit} from '@angular/core';
import { NgClass } from '@angular/common';
import {TranslateModule} from "@ngx-translate/core";
import {LocalStorageService} from "../../services/local-storage.service";
import {Category} from "../../models/interfaces";
import {EventMessageService} from "../../services/event-message.service";
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { IconComponent } from 'src/app/shared/icon/icon.component';

@Component({
  selector: 'bae-categories-panel',
  standalone: true,
  imports: [
    TranslateModule,
    IconComponent,
    NgClass
  ],
  templateUrl: './categories-panel.component.html',
  styleUrl: './categories-panel.component.css'
})
export class CategoriesPanelComponent implements OnInit, OnDestroy {
  selected: Category[] = [];
  private destroy$ = new Subject<void>();

  constructor(private localStorage: LocalStorageService, private eventMessage: EventMessageService) {
    this.selected = [];
    this.eventMessage.messages$
    .pipe(takeUntil(this.destroy$))
    .subscribe(ev => {
      if(ev.type === 'AddedFilter') {
        const cat = ev.value as Category; 
        const index = this.selected.findIndex(item => item.id === cat.id);
        if(index == -1) {
          this.selected.push(ev.value as Category)
        }
      } else if(ev.type === 'RemovedFilter') {
        const cat = ev.value as Category; 
        const index = this.selected.findIndex(item => item.id === cat.id);
        if(index > -1) {
          this.selected.splice(index,1);
        }
      }
    })
  }
  ngOnInit(): void {
    const stored:any = this.localStorage.getObject('selected_categories')
    this.selected = Array.isArray(stored) ? stored as Category[] : []
  }

  ngOnDestroy(){
    this.destroy$.next();
    this.destroy$.complete();
  }

  notifyDismiss(cat: Category) {
    console.log('Category dismissed: '+ JSON.stringify(cat));
    this.localStorage.removeCategoryFilter(cat);
    this.eventMessage.emitRemovedFilter(cat);
    this.eventMessage.emitFiltersCommitted();
  }

  hasLongWord(str: string | undefined, threshold = 20) {
    if(str){
      return str.split(/\s+/).some(word => word.length > threshold);
    } else {
      return false
    }   
  }

}
