import { Component, inject, OnInit, ChangeDetectionStrategy, signal } from '@angular/core';
import { NgbNavModule } from '@ng-bootstrap/ng-bootstrap';
import { ButtonComponent, NavTabsComponent, ToolbarComponent } from '../../../../shared/ui';

import { PlanificationStateService } from './planification-state.service';
import { PlanifTabFacturesComponent, PlanifTabFneComponent } from './ui';

@Component({
  selector: 'app-planification',
  providers: [PlanificationStateService],
  imports: [ToolbarComponent, ButtonComponent, NgbNavModule, NavTabsComponent, PlanifTabFacturesComponent, PlanifTabFneComponent],
  templateUrl: './planification.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './planification.component.scss',
})
export class PlanificationComponent implements OnInit {
  protected readonly state = inject(PlanificationStateService);
  protected readonly activeMainTab = signal('def');

  ngOnInit(): void {
    this.state.load();
  }

  protected onMainTabChange(tab: string): void {
    this.activeMainTab.set(tab);
    this.state.onMainTabChange(tab);
  }
}
