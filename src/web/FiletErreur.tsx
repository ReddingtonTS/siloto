import { Component, type ReactNode } from 'react';

/** Évite une page blanche si un écran échoue. Les saisies sont déjà enregistrées sur l'appareil. */
export class FiletErreur extends Component<{ children: ReactNode }, { echec: boolean }> {
  override state = { echec: false };
  static getDerivedStateFromError = () => ({ echec: true });
  override render() {
    if (!this.state.echec) return this.props.children;
    return (
      <main className="page">
        <h1>Cet écran n'a pas pu s'afficher</h1>
        <p>Vos saisies enregistrées sont conservées sur cet appareil.</p>
        <button type="button" className="bouton principal" onClick={() => location.reload()}>Recharger Siloto</button>
      </main>
    );
  }
}
