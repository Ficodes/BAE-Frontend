import {Component, Input} from '@angular/core';
import { CommonModule } from '@angular/common';
import {components} from "../../models/product-catalog";
type Category = components["schemas"]["Category"];

@Component({
  selector: 'bae-badge',
  templateUrl: './badge.component.html',
  styleUrl: './badge.component.css'
})
export class BadgeComponent {
  @Input() category:Category = {name:'Default'}
}
