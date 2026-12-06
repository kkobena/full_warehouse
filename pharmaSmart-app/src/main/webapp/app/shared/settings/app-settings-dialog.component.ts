import { Component, OnInit, inject, ChangeDetectionStrategy, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { AppSettingsService } from 'app/core/config/app-settings.service';
import { ButtonComponent, CardComponent } from '../ui';
import { BackendManagerService } from '../services/backend-manager.service';

@Component({
  selector: 'app-app-settings-dialog',
  imports: [CommonModule, FormsModule, CardComponent, ButtonComponent],
  styleUrls: ['../../entities/common-modal.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="modal-header">
      <h4 class="modal-title">Configuration du serveur</h4>
      <button type="button" class="btn-close" aria-label="Close" (click)="dismiss()"></button>
    </div>
    <app-card [variant]="'form'">
      <div class="modal-body">
        <div class="alert alert-info">
          <i class="bi bi-info-circle"></i>
          Configurez l'adresse du serveur backend pour vous connecter à votre système PharmaSmart sur le réseau local.
        </div>

        <form #settingsForm="ngForm">
          <div class="mb-3">
            <label for="apiServerUrl" class="form-label">
              <strong>Adresse du Serveur Backend</strong>
            </label>
            <input
              type="url"
              class="form-control"
              id="apiServerUrl"
              name="apiServerUrl"
              [ngModel]="apiServerUrl()"
              (ngModelChange)="apiServerUrl.set($event)"
              placeholder="http://192.168.1.100:8080"
              required
              pattern="http?://.+"
            />
            <div class="form-text">Exemples: http://localhost:8080, http://192.168.1.100:8080</div>
          </div>

          <div class="d-flex gap-2 mb-3">
            <button
              type="button"
              class="btn btn-sm btn-outline-primary"
              (click)="testConnection()"
              [disabled]="testing() || !apiServerUrl()"
            >
              <i class="bi" [ngClass]="testing() ? 'bi-hourglass-split' : 'bi-wifi'"></i>
              {{ testing() ? 'Test en cours...' : 'Tester la connexion' }}
            </button>

            <button type="button" class="btn btn-sm btn-outline-secondary" (click)="resetToDefaults()">
              <i class="bi bi-arrow-counterclockwise"></i>
              Réinitialiser
            </button>
          </div>
          @if (connectionTestResult() !== null) {
            <div
              class="alert"
              [class]="{
                'alert-success': connectionTestResult() === true,
                'alert-danger': connectionTestResult() === false,
              }"
            >
              <i
                class="bi"
                [class]="{
                  'bi-check-circle': connectionTestResult() === true,
                  'bi-x-circle': connectionTestResult() === false,
                }"
              ></i>

              {{ connectionTestResult() ? 'Connexion réussie!' : errorMsg() }}
            </div>
          }

          @if (isRestarting()) {
            <div class="alert alert-info">
              <div class="d-flex align-items-center mb-2">
                <i class="bi bi-arrow-repeat me-2"></i>
                <strong>{{ restartMessage() }}</strong>
              </div>
              <div class="progress" role="progressbar" [attr.aria-valuenow]="restartProgress()" aria-valuemin="0" aria-valuemax="100">
                <div class="progress-bar" [style.width.%]="restartProgress()"></div>
              </div>
              <small class="text-muted mt-2 d-block">Veuillez patienter pendant le redémarrage du serveur...</small>
            </div>
          }
        </form>

        <div class="mt-4 pt-3 border-top">
          <h6>Informations:</h6>
          <ul class="small text-muted">
            <li>Le serveur doit être accessible sur votre réseau local</li>
            <li>Assurez-vous que le port (généralement 8080) n'est pas bloqué par le pare-feu</li>
            <li>L'application redémarrera automatiquement après la sauvegarde</li>
          </ul>
        </div>
      </div>
    </app-card>

    <div class="modal-footer">
      <app-button
        class="mr-2"
        (clicked)="dismiss()"
        icon="fa-solid fa-xmark"
        label="Annuler"
        [raised]="true"
        severity="secondary"
        type="button"
      ></app-button>
      <app-button
        [disabled]="!apiServerUrl() || testing() || isRestarting()"
        [loading]="isRestarting()"
        class="mr-1"
        icon="fa-solid fa-check"
        label="Enregistrer et Redémarrer"
        [raised]="true"
        severity="primary"
        (clicked)="save()"
        type="button"
      ></app-button>
    </div>
  `,
})
export class AppSettingsDialogComponent implements OnInit {
  protected readonly apiServerUrl = signal('');
  protected readonly errorMsg = signal("Échec de la connexion. Vérifiez l'adresse et réessayez.");
  protected readonly testing = signal(false);
  protected readonly connectionTestResult = signal<boolean | null>(null);
  protected readonly isRestarting = signal(false);
  protected readonly restartMessage = signal('Redémarrage en cours...');
  protected readonly restartProgress = signal(0);
  protected readonly isBundledBackend = signal(false);

  private readonly backendManager = inject(BackendManagerService);

  constructor(
    public activeModal: NgbActiveModal,
    private appSettingsService: AppSettingsService,
  ) {}

  async ngOnInit(): Promise<void> {
    const settings = this.appSettingsService.getSettings();
    this.apiServerUrl.set(settings.apiServerUrl);

    // Check if running in Tauri bundled backend mode
    this.isBundledBackend.set(await this.backendManager.isBundledBackendAvailable());
  }

  async testConnection(): Promise<void> {
    this.testing.set(true);
    this.connectionTestResult.set(null);

    try {
      this.connectionTestResult.set(await this.appSettingsService.testConnection(this.apiServerUrl()));
    } catch (error) {
      this.connectionTestResult.set(false);
    } finally {
      this.testing.set(false);
    }
  }

  resetToDefaults(): void {
    this.apiServerUrl.set('http://localhost:9080');
    this.connectionTestResult.set(null);
  }

  async save(): Promise<void> {
    this.appSettingsService.updateApiServerUrl(this.apiServerUrl());

    if (this.isBundledBackend()) {
      // Persist the port to config.json so the backend restarts on the right port.
      await this.savePortToConfig();
      this.restartBackendAndClose();
    } else {
      this.activeModal.close('saved');
      setTimeout(() => window.location.reload(), 500);
    }
  }

  private async savePortToConfig(): Promise<void> {
    try {
      const url = new URL(this.apiServerUrl());
      const port = parseInt(url.port || '9080', 10);
      if (!isNaN(port) && port > 0 && port < 65536) {
        const { invoke } = await import('@tauri-apps/api/core');
        await invoke('save_server_port', { port });
      }
    } catch (e) {
      console.warn('[AppSettings] could not persist port to config.json:', e);
    }
  }

  private restartBackendAndClose(): void {
    this.isRestarting.set(true);
    this.restartMessage.set('Arrêt du serveur...');
    this.restartProgress.set(10);

    this.backendManager.restartBackend().subscribe({
      next: message => {
        console.log('Backend restart successful:', message);
        this.restartMessage.set('Redémarrage terminé!');
        this.restartProgress.set(100);

        // Close dialog and reload after successful restart
        setTimeout(() => {
          this.activeModal.close('saved');
          window.location.reload();
        }, 1000);
      },
      error: error => {
        console.error('Backend restart failed:', error);
        this.isRestarting.set(false);
        this.restartMessage.set('Échec du redémarrage');
        this.connectionTestResult.set(false);
        this.errorMsg.set('Échec du redémarrage du serveur: ' + error);

        // Fallback: try reloading anyway
        setTimeout(() => {
          window.location.reload();
        }, 2000);
      },
    });

    // Simulate progress during restart
    this.simulateRestartProgress();
  }

  private simulateRestartProgress(): void {
    const progressSteps = [
      { delay: 500, progress: 20, message: 'Arrêt du serveur...' },
      { delay: 1500, progress: 40, message: 'Démarrage du nouveau processus...' },
      { delay: 3000, progress: 60, message: 'Initialisation du serveur...' },
      { delay: 5000, progress: 80, message: 'Vérification de la disponibilité...' },
      { delay: 7000, progress: 95, message: 'Finalisation...' },
    ];

    progressSteps.forEach(step => {
      setTimeout(() => {
        if (this.isRestarting() && this.restartProgress() < 100) {
          this.restartProgress.set(step.progress);
          this.restartMessage.set(step.message);
        }
      }, step.delay);
    });
  }

  dismiss(): void {
    this.activeModal.dismiss('cancel');
  }
}
