import { Component, inject, OnInit, ChangeDetectionStrategy, input, signal } from '@angular/core';
import { HttpResponse } from '@angular/common/http';
import { Router, RouterModule } from '@angular/router';
import { IMagasin } from '../../shared/model';
import { MagasinService } from 'app/features/magasin/data-access/services/magasin.service';
import { NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { AbilityService } from '../../core/auth/ability.service';
import { NgbConfirmDialogService } from '../../shared/dialog/ngb-confirm-dialog/ngb-confirm-dialog.directive';
import { NotificationService } from '../../shared/services/notification.service';
import { ButtonComponent, DataTableComponent, IconFieldComponent, ToolbarComponent } from '../../shared/ui';
import { CardComponent } from 'app/shared/ui';
import { ChampRechercheTableauDirective, LigneNavigableDirective } from 'app/shared/ui/data-table/navigation-clavier-tableau';
@Component({
  selector: 'app-depot',

  imports: [
    CardComponent,
    RouterModule,
    ButtonComponent,
    ChampRechercheTableauDirective,
    DataTableComponent,
    LigneNavigableDirective,
    ToolbarComponent,
    NgbTooltip,
    IconFieldComponent,
  ],
  templateUrl: './depot.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './depot.component.scss',
})
export class DepotComponent implements OnInit {
  /**
   * Code de l'entrée de navigation dont cet écran est le contenu.
   *
   * <p>Fourni par le layout : le titre de la barre suit le libellé du menu — ou son `titre_long`
   * quand la barre nomme plus longuement. Un écran atteint depuis deux menus affiche donc le nom
   * de celui par lequel on est entré.
   */
  readonly navCode = input<string>('');

  protected readonly ability = inject(AbilityService);
  protected readonly canNewVente = this.ability.canSignal('execute', 'depot.liste-depots');
  protected readonly canCreate = this.ability.canSignal('create', 'depot.liste-depots');
  protected readonly canEdit = this.ability.canSignal('edit', 'depot.liste-depots');
  protected readonly canDelete = this.ability.canSignal('delete', 'depot.liste-depots');
  protected readonly canReturn = this.ability.canSignal('access', 'depot.retour-depot');
  protected readonly depots = signal<IMagasin[]>([]);
  protected readonly loading = signal(false);
  private magasinService = inject(MagasinService);
  private router = inject(Router);
  private readonly confirmDialog = inject(NgbConfirmDialogService);
  private readonly notificationService = inject(NotificationService);

  ngOnInit(): void {
    this.loadAll();
  }

  loadAll(): void {
    this.loading.set(true);
    this.magasinService.fetchAllDepots().subscribe({
      next: (res: HttpResponse<IMagasin[]>) => {
        this.depots.set(res.body || []);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.notificationService.error('Une erreur est survenue lors du chargement des dépôts.');
      },
    });
  }

  onEdit(depot: IMagasin): void {
    this.router.navigate(['/depot', depot.id, 'edit']);
  }

  onCreate(): void {
    this.router.navigate(['/depot', 'new']);
  }

  onNewVente(): void {
    this.router.navigate(['/sales-home', 'vente-depot']);
  }

  onDelete(depot: IMagasin): void {
    this.confirmDialog.onConfirm(
      () => {
        this.magasinService.delete(depot.id).subscribe({
          next: () => {
            this.notificationService.success('Le dépôt a été supprimé avec succès.');
            this.loadAll();
          },
        });
      },
      'Suppression du dépôt',
      'Etes-vous sûr de vouloir changer le dépôt ?',
      null,
    );
  }
}
