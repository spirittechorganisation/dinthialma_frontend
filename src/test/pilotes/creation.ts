/**
 * FR38 — Pilote de l'assistant « Créer une tontine » pour les tests (écrans validés le 02/12/2026) :
 * 1. catégorie  2. objectif (ou type)  3. montant et rythme  4. calendrier (rotative : membres, début, limite ;
 * épargne : dates, limite, règle de retrait)  5. rotative : jackpot et réglages des tours (« Personnaliser » :
 * gagnants, ouverture, remise)  6. commission (valeur au pavé sur le même écran)  7. récapitulatif et nom.
 * FR39 : deux écrans entre la commission et le récapitulatif (moyens de paiement, puis de réception).
 * `piloterCreation` déroule un scénario (choix du gestionnaire) jusqu'à « Créer la tontine ».
 */
import { screen, within, fireEvent } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import type { ScenarioCreation } from '@/pages/tontine/creation/scenariosCreation'

/** Catégorie de l'écran 1 pour chaque objectif */
export const CATEGORIE_OBJECTIF: Record<string, string> = {
  'Tontine classique': 'Entre proches', Quartier: 'Entre proches', Famille: 'Entre proches', Travail: 'Entre proches', 'Marché': 'Entre proches',
  Tabaski: 'Pour un événement', Mariage: 'Pour un événement', 'Baptême': 'Pour un événement',
  'Pèlerinage': 'Pour un projet', Construction: 'Pour un projet', Business: 'Pour un projet', 'Études': 'Pour un projet', Voyage: 'Pour un projet',
  'Autre chose': 'Autre chose',
}

const LIBELLE_ORDRE: Record<string, string> = { ROTATION: 'Ordre fixe', ALEATOIRE: 'Tirage au sort', MANUEL: 'Je choisis', HYBRIDE: 'Mixte' }
const LIBELLE_COMMISSION = { POURCENTAGE_JACKPOT: '% du jackpot', FRAIS_FIXES_PAR_CYCLE: 'Frais fixes par tour', FRAIS_ADHESION: 'Frais d\'adhésion' }

/** Bouton principal (le premier des exemplaires : barre du bas, panneau grand écran) */
export const principal = (nom: string | RegExp) => screen.getAllByRole('button', { name: nom })[0]
export const continuer = (user: UserEvent) => user.click(principal('Continuer'))
/** Titre de l'écran courant */
export const titreEcran = () => screen.getByRole('heading', { level: 2 }).textContent
export const choisir = (user: UserEvent, groupe: string | RegExp, option: string | RegExp) =>
  user.click(within(screen.getByRole('radiogroup', { name: groupe })).getByRole('radio', { name: option }))

/** Libellé de la carte « Comment s'ouvrent les tours ? » pour une combinaison démarrage × ouverture */
export function carteOuverture(modeCycle: 'AUTOMATIQUE' | 'MANUEL' = 'AUTOMATIQUE', ouverture: 'A_LA_DATE' | 'A_LA_REMISE' = 'A_LA_DATE') {
  if (modeCycle === 'AUTOMATIQUE') return ouverture === 'A_LA_DATE' ? 'Tout seuls, à leur date' : 'Tout seuls, après la remise'
  return ouverture === 'A_LA_DATE' ? 'Je démarre chaque tour' : 'Je démarre, après la remise'
}

/** Écran 1 (catégorie) puis objectif, ou type pour « Autre chose » ; s'arrête sur l'écran du montant */
export async function choisirObjectif(user: UserEvent, objectif: string, typeAutre?: string) {
  await choisir(user, 'Pour quoi cotisez-vous ?', CATEGORIE_OBJECTIF[objectif])
  await continuer(user)
  if (objectif === 'Autre chose') await choisir(user, 'Type', typeAutre ?? 'Chacun son tour')
  else await choisir(user, 'Objectif de la tontine', objectif)
  await continuer(user)
}

/**
 * FR39 : écrans « Comment les membres paient ? » et « Comment reçoivent-ils l'argent ? », puis FR07 :
 * « Qui voit la caisse ? », choix par défaut ; arrive au récapitulatif
 */
export async function passerMoyens(user: UserEvent) {
  await continuer(user)
  await continuer(user)
  await continuer(user)
}

/** Remet le montant à zéro puis tape les touches du pavé */
export async function saisirPave(user: UserEvent, touches: string[]) {
  const pave = screen.getByLabelText('Pavé numérique')
  for (let i = 0; i < 8; i++) await user.click(within(pave).getByRole('button', { name: 'Effacer' }))
  for (const t of touches) await user.click(within(pave).getByRole('button', { name: t }))
}

/** Jour limite : ouvre la grille et choisit (« dimanche », ou « 5 » / « DERNIER » pour un rythme au mois) */
export async function choisirJourLimite(user: UserEvent, jour: string) {
  await user.click(screen.getByRole('button', { name: /^Jour limite de paiement :/ }))
  const grille = within(await screen.findByRole('dialog', { name: 'Jour limite de paiement' }))
  const nom = jour === 'DERNIER' ? 'Le dernier jour du mois' : /^\d+$/.test(jour) ? `Le ${jour} du mois` : jour
  await user.click(grille.getByRole('radio', { name: nom }))
}

export async function piloterCreation(user: UserEvent, s: ScenarioCreation) {
  await choisirObjectif(user, s.objectif, s.typeAutre)

  // Montant et rythme
  if (s.libre) {
    await choisir(user, 'Montant', 'Montant libre')
    if (s.libre.minimum) await user.type(screen.getByRole('textbox', { name: 'Minimum par cotisation (facultatif)' }), s.libre.minimum)
  }
  if (s.montant) await saisirPave(user, s.montant)
  if (s.rythme) await choisir(user, 'Rythme des cotisations', s.rythme)
  await continuer(user)

  // Calendrier
  if (s.jourSemaine) await choisirJourLimite(user, s.jourSemaine)
  if (s.jourMois) await choisirJourLimite(user, s.jourMois)
  if (s.heure) await choisir(user, 'Heure limite de paiement', s.heure)
  if (titreEcran() === 'Jusqu’à quand ?') {
    if (s.dateEvenement) fireEvent.change(screen.getByLabelText('Événement'), { target: { value: s.dateEvenement } })
    if (s.retraitsInterdits) await choisir(user, 'Les membres peuvent-ils retirer leur argent avant la fin ?', 'Non')
    await continuer(user)
  } else {
    for (let i = 0; i < (s.membresEnPlus ?? 0); i++) await user.click(screen.getByRole('button', { name: 'Plus' }))
    await continuer(user)
    // Jackpot et réglages des tours
    for (let i = 0; i < (s.cotisationsEnPlus ?? 0); i++) await user.click(screen.getByRole('button', { name: 'Plus' }))
    const personnaliser = !!(s.gagnantsEnPlus || s.ordre || s.modeCycle || s.declenchement || s.ouverture || s.remiseAuto)
    if (personnaliser) {
      await choisir(user, 'Réglages des tours', 'Personnaliser')
      await continuer(user)
      for (let i = 0; i < (s.gagnantsEnPlus ?? 0); i++) await user.click(screen.getByRole('button', { name: 'Plus' }))
      if (s.ordre) await choisir(user, 'Ordre des gagnants', LIBELLE_ORDRE[s.ordre] ?? s.ordre)
      await continuer(user)
      await choisir(user, 'Comment s’ouvrent les tours ?', carteOuverture(s.modeCycle, s.ouverture))
      await continuer(user)
      if (s.declenchement === 'TOUS_PAYES') await choisir(user, 'Remise du jackpot', 'Dès que tous ont payé')
      if (s.remiseAuto) await user.click(screen.getByRole('switch'))
    }
    await continuer(user)
  }

  // Commission : la valeur se saisit sur le même écran
  if (s.commission) {
    await choisir(user, 'Commission du gestionnaire', LIBELLE_COMMISSION[s.commission.type])
    await user.type(screen.getByRole('textbox', { name: 'Valeur de la commission' }), s.commission.valeur)
  }
  await continuer(user)

  // FR39 : moyens de paiement, puis de réception (choix par défaut : rien n'est envoyé)
  await passerMoyens(user)

  // Récapitulatif : nom et description
  if (s.nomTontine) {
    const champ = screen.getByRole('textbox', { name: 'Nom de la tontine' })
    await user.clear(champ)
    await user.type(champ, s.nomTontine)
  }
  if (s.description) {
    await user.click(screen.getByRole('button', { name: '+ Description' }))
    await user.type(screen.getByRole('textbox', { name: 'Description (facultatif)' }), s.description)
  }
  await user.click(principal('Créer la tontine'))
}
