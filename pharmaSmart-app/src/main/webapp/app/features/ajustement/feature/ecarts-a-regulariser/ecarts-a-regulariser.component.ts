import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal
} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {DecimalPipe} from '@angular/common';
import {Router} from '@angular/router';
import {NgbTooltip} from '@ng-bootstrap/ng-bootstrap';
import {AjustementApiService} from '../../data-access/services/ajustement-api.service';
import {IEcartStock} from '../../models';
import {
  ButtonComponent,
  CardComponent,
  DataTableComponent,
  HintComponent,
  ToolbarComponent
} from '../../../../shared/ui';

@Component({
  selector: 'app-ecarts-a-regulariser',
  templateUrl: './ecarts-a-regulariser.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DecimalPipe, NgbTooltip, ButtonComponent, DataTableComponent, HintComponent, ToolbarComponent, CardComponent],
})
export class EcartsARegulariserComponent implements OnInit {
  protected readonly ecarts = signal<IEcartStock[]>([]);
  protected readonly loading = signal(false);
  protected readonly erreur = signal<string | null>(null);
  protected readonly sousTitre = computed(() => {
    if (this.erreur()) {
      return this.erreur()!;
    }
    const liste = this.ecarts();
    const unites = liste.reduce((total, e) => total + e.ecart, 0);
    return liste.length ? `${liste.length} produit(s), ${unites} unité(s) non expliquée(s)` : '';
  });

  private readonly api = inject(AjustementApiService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    this.charger();
  }

  protected charger(): void {
    this.loading.set(true);
    this.erreur.set(null);
    this.api
      .listEcartsARegulariser()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ecarts => {
          this.ecarts.set(ecarts);
          this.loading.set(false);
        },
        error: () => {
          this.erreur.set('Impossible de charger les écarts');
          this.loading.set(false);
        },
      });
  }

  protected retour(): void {
    this.router.navigate(['/features-ajustement']);
  }

  protected nouvelAjustement(): void {
    this.router.navigate(['/features-ajustement/new']);
  }
}
