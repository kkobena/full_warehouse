import { Routes } from '@angular/router';

const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./feature/metriques.component').then(m => m.MetriquesComponent),
    data: { pageTitle: 'Métriques & santé du poste' },
  },
];

export default routes;
