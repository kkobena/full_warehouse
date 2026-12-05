import { marquerCellule, natureDuTexte, suivreLesNombresDesTableaux } from './nombres-dans-les-tableaux';

describe('nombres dans les tableaux', () => {
  it('reconnaît un nombre affiché à la française, négatif ou non', () => {
    expect(natureDuTexte('50 000')).toBe('nombre');
    expect(natureDuTexte('-5 000')).toBe('negatif');
    expect(natureDuTexte('−6 300')).toBe('negatif');
    expect(natureDuTexte('+8 000')).toBe('nombre');
    expect(natureDuTexte('12,5 %')).toBe('nombre');
    expect(natureDuTexte(' 117 680 F ')).toBe('nombre');
    expect(natureDuTexte('0')).toBe('nombre');
  });

  it("« -0 » n'est pas un négatif", () => {
    expect(natureDuTexte('-0')).toBe('nombre');
  });

  it('laisse le texte, les dates, les heures et les codes', () => {
    expect(natureDuTexte('A.Administrator')).toBeNull();
    expect(natureDuTexte('3 boîtes')).toBeNull();
    expect(natureDuTexte('05/12/2026')).toBeNull();
    expect(natureDuTexte('18:27')).toBeNull();
    expect(natureDuTexte('3400936404458')).toBeNull();
    expect(natureDuTexte('')).toBeNull();
    expect(natureDuTexte('-')).toBeNull();
  });

  it('pose et retire les classes selon la valeur du moment', () => {
    const td = document.createElement('td');
    td.textContent = '-6 300';
    marquerCellule(td);
    expect(td.classList).toContain('cellule-nombre');
    expect(td.classList).toContain('cellule-negative');

    td.textContent = '6 300';
    marquerCellule(td);
    expect(td.classList).toContain('cellule-nombre');
    expect(td.classList).not.toContain('cellule-negative');

    td.textContent = 'Fermée';
    marquerCellule(td);
    expect(td.classList).not.toContain('cellule-nombre');
  });

  it('suit les lignes ajoutées après coup', async () => {
    const tableau = document.createElement('table');
    tableau.innerHTML = '<tbody><tr><td>10</td></tr></tbody>';
    document.body.appendChild(tableau);
    const arreter = suivreLesNombresDesTableaux(tableau);
    expect(tableau.querySelector('td')!.classList).toContain('cellule-nombre');

    const ligne = document.createElement('tr');
    ligne.innerHTML = '<td>-2 000</td>';
    tableau.querySelector('tbody')!.appendChild(ligne);
    await new Promise(resolve => setTimeout(resolve, 50));

    expect(ligne.querySelector('td')!.classList).toContain('cellule-negative');
    arreter();
    tableau.remove();
  });
});
