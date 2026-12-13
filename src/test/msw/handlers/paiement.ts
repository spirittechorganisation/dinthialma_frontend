/**
 * FR39 — Simulation des frais (B58) : réponse du backend imitée pour les tests (tarifs de référence du
 * backend : Wave 1 % arrondi au franc supérieur et plafonné à 5 000 F, Orange Money retrait 0,8 %).
 * Ces taux ne servent qu'aux réponses simulées : l'application n'en a aucun.
 */
import { http } from 'msw'
import { API, ok } from '../api'

export function simulationFrais(montant: number) {
  const fraisWave = Math.min(Math.ceil(montant / 100), 5000)
  const retraitOm = Math.ceil((montant * 8) / 1000)
  return {
    montant,
    montantAEnvoyer: { CASH: montant, WAVE: montant, ORANGE_MONEY: montant + retraitOm },
    remise: [
      { moyen: 'CASH', montantBrut: montant, frais: 0, montantVerse: montant, fraisRetraitMembre: 0 },
      { moyen: 'WAVE', montantBrut: montant, frais: fraisWave, montantVerse: montant - fraisWave, fraisRetraitMembre: 0 },
      { moyen: 'ORANGE_MONEY', montantBrut: montant, frais: 0, montantVerse: montant, fraisRetraitMembre: retraitOm },
    ],
  }
}

export const paiementHandlers = [
  http.get(`${API}/v1/public/frais-paiement/simulation`, ({ request }) =>
    ok(simulationFrais(Number(new URL(request.url).searchParams.get('montant'))))),
]
