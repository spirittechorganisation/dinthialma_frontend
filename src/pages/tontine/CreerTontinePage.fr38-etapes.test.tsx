/**
 * FR38 — Assistant « Créer une tontine » sans défilement (écrans validés le 02/12/2026) : le moins d'écrans possible,
 * la même forme pour tous les types. Rotative : 7 écrans (10 avec « Personnaliser ») ; épargne : 6.
 * Chaque écran : ce qui s'affiche, « Continuer », retour arrière (valeurs conservées), écrans sautés selon le type
 * et « Recommandés / Personnaliser » ; barre de progression. Le corps envoyé : CreerTontinePage.fr38-corps.test.tsx.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { screen, within, fireEvent, waitFor } from '@testing-library/react'
import { Routes, Route, Link } from 'react-router-dom'
import { http } from 'msw'
import { API, ok } from '@/test/msw/api'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { choisir, choisirJourLimite, choisirObjectif, continuer, passerMoyens, principal, saisirPave, titreEcran } from '@/test/pilotes/creation'
import { CreerTontinePage } from './CreerTontinePage'

function afficher() {
  server.use(
    http.get(`${API}/v1/code-list/type/ORDRE_BENEFICIAIRE`, () => ok(['ROTATION', 'ALEATOIRE', 'MANUEL', 'HYBRIDE']
      .map((value, i) => ({ id: `o${i}`, type: 'ORDRE_BENEFICIAIRE', value, description: value, systemAssign: true })))),
    http.get(`${API}/v1/tontines/simulation`, () => ok({
      premiereEcheance: '2026-12-20T23:59:00Z', derniereEcheance: '2027-09-20T23:59:00Z', nombreTours: 10, cotisationsParTour: 1,
      echeances: Array.from({ length: 7 }, (_, i) => ({ numero: i + 1 })), tours: [],
    })),
  )
  return renderWithProviders(
    <Routes>
      <Route path="/accueil" element={<p>Accueil</p>} />
      <Route path="/creer" element={<CreerTontinePage />} />
    </Routes>,
    { route: '/creer', auth: 'membre' },
  )
}

type User = ReturnType<typeof afficher>['user']
const etape = () => screen.getByLabelText(/^Étape \d+ sur \d+$/).getAttribute('aria-label')
const retour = (user: User) => user.click(screen.getByRole('button', { name: 'Retour' }))
/** Zone principale (le panneau grand écran, masqué sur mobile, répète montants et numéros d'étapes) */
const principale = () => within(screen.getByRole('main'))
const radio = (nom: string | RegExp) => screen.getByRole('radio', { name: nom })

/** Rotative « Tontine classique » jusqu'à l'écran du jackpot */
async function jusquAuJackpot(user: User) {
  await choisirObjectif(user, 'Tontine classique')
  await continuer(user) // montant et rythme
  await continuer(user) // membres et calendrier
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-20T10:00:00Z'))
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
})

afterEach(() => { vi.useRealTimers() })

describe('FR38 — objectif en deux écrans', () => {
  it('écran 1 : quatre catégories, « Continuer » inactif tant que rien n’est choisi', async () => {
    const { user } = afficher()

    expect(titreEcran()).toBe('Pour quoi cotisez-vous ?')
    expect(etape()).toBe('Étape 1 sur 10') // FR39 : deux écrans de moyens de paiement ; FR07 : écran de la caisse
    const groupe = within(screen.getByRole('radiogroup', { name: 'Pour quoi cotisez-vous ?' }))
    expect(groupe.getAllByRole('radio').map((r) => r.getAttribute('aria-label'))).toEqual(['Entre proches', 'Pour un événement', 'Pour un projet', 'Autre chose'])
    expect(principal('Continuer')).toBeDisabled()

    await user.click(groupe.getByRole('radio', { name: 'Pour un événement' }))
    expect(principal('Continuer')).toBeEnabled()
  })

  it('écran 2 : les objectifs de la catégorie, description au-dessus de « Continuer » ; retour garde la catégorie', async () => {
    const { user } = afficher()
    await choisir(user, 'Pour quoi cotisez-vous ?', 'Pour un événement')
    await continuer(user)

    expect(titreEcran()).toBe('Pour un événement')
    const objectifs = within(screen.getByRole('radiogroup', { name: 'Objectif de la tontine' })).getAllByRole('radio')
    expect(objectifs.map((r) => r.textContent)).toEqual(['Tabaski', 'Mariage', 'Baptême'])
    expect(principal('Continuer')).toBeDisabled()

    await choisir(user, 'Objectif de la tontine', 'Mariage')
    expect(screen.getAllByText(/Préparez les dépenses du mariage/).length).toBeGreaterThan(0)

    await retour(user)
    expect(radio('Pour un événement')).toHaveAttribute('aria-checked', 'true')
    await continuer(user)
    expect(radio('Mariage')).toHaveAttribute('aria-checked', 'true')
  })

  it('« Autre chose » : écran du type au lieu des objectifs', async () => {
    const { user } = afficher()
    await choisir(user, 'Pour quoi cotisez-vous ?', 'Autre chose')
    await continuer(user)

    expect(titreEcran()).toBe('Comment fonctionne votre tontine ?')
    expect(within(screen.getByRole('radiogroup', { name: 'Type' })).getAllByRole('radio').map((r) => r.getAttribute('aria-label')))
      .toEqual(['Chacun son tour', 'Pour un événement'])
    await choisir(user, 'Type', 'Pour un événement')
    expect(etape()).toBe('Étape 2 sur 9') // FR39 : deux écrans de moyens de paiement ; FR07 : écran de la caisse
  })

  it('« Retour » sur le premier écran quitte l’assistant', async () => {
    const { user } = renderWithProviders(
      <Routes>
        <Route path="/accueil" element={<Link to="/creer">Créer</Link>} />
        <Route path="/creer" element={<CreerTontinePage />} />
      </Routes>,
      { route: '/accueil', auth: 'membre' },
    )
    await user.click(screen.getByRole('link', { name: 'Créer' }))
    expect(titreEcran()).toBe('Pour quoi cotisez-vous ?')

    await retour(user)

    expect(await screen.findByRole('link', { name: 'Créer' })).toBeInTheDocument()
  })
})

describe('FR38 — combien et à quel rythme ?', () => {
  it('pavé et rythme sur le même écran ; Jour / Semaine / Mois / Autre, le rythme écrit en gros', async () => {
    const { user } = afficher()
    await choisirObjectif(user, 'Tontine classique')

    expect(titreEcran()).toBe('Combien et à quel rythme ?')
    expect(etape()).toBe('Étape 3 sur 10') // FR39 : deux écrans de moyens de paiement ; FR07 : écran de la caisse
    expect(screen.getByLabelText('Pavé numérique')).toBeInTheDocument()
    const rythme = within(screen.getByRole('radiogroup', { name: 'Rythme des cotisations' }))
    expect(rythme.getAllByRole('radio').map((r) => r.textContent)).toEqual(['Jour', 'Semaine', 'Mois', 'Autre'])
    expect(rythme.getByRole('radio', { name: 'Mois' })).toHaveAttribute('aria-checked', 'true')
    expect(principale().getByText('Chaque mois')).toBeInTheDocument()

    await user.click(rythme.getByRole('radio', { name: 'Semaine' }))
    expect(principale().getByText('Chaque semaine')).toBeInTheDocument()
  })

  it('« Autre » : tous les 9 jours', async () => {
    const { user } = afficher()
    await choisirObjectif(user, 'Tontine classique')

    await user.click(radio('Autre rythme'))
    const fenetre = within(await screen.findByRole('dialog', { name: 'Autre rythme' }))
    await user.click(fenetre.getByRole('radio', { name: 'jours' }))
    for (let i = 0; i < 7; i++) await user.click(fenetre.getByRole('button', { name: 'Plus' })) // 2 → 9
    expect(fenetre.getByText('Tous les 9 jours')).toBeInTheDocument()
    await user.click(fenetre.getByRole('button', { name: 'Valider' }))

    expect(principale().getByText('Tous les 9 jours')).toBeInTheDocument()
    expect(radio('Autre rythme')).toHaveAttribute('aria-checked', 'true')
  })

  it('montant nul : message, on reste sur l’écran', async () => {
    const { user } = afficher()
    await choisirObjectif(user, 'Tontine classique')
    await saisirPave(user, [])
    await continuer(user)

    expect((await screen.findAllByRole('alert'))[0]).toHaveTextContent('Indiquez le montant.')
    expect(titreEcran()).toBe('Combien et à quel rythme ?')
  })

  it('épargne : « Montant fixe / Montant libre » au-dessus du pavé ; libre = minimum facultatif', async () => {
    const { user } = afficher()
    await choisirObjectif(user, 'Mariage')

    expect(radio('Montant fixe')).toHaveAttribute('aria-checked', 'true')
    await choisir(user, 'Montant', 'Montant libre')
    expect(screen.queryByLabelText('Pavé numérique')).not.toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Minimum par cotisation (facultatif)' })).toBeInTheDocument()
  })
})

describe('FR38 — calendrier', () => {
  it('rotative : membres, date de début et limite de paiement, les uns sous les autres', async () => {
    const { user } = afficher()
    await choisirObjectif(user, 'Tontine classique')
    await continuer(user)

    expect(titreEcran()).toBe('Membres et calendrier')
    expect(principale().getByText('10')).toBeInTheDocument()
    expect(screen.getByLabelText('Date de début')).toHaveValue('2026-11-20')
    expect(screen.getByRole('button', { name: 'Jour limite de paiement : Pas de jour fixe' })).toBeInTheDocument()
    expect(within(screen.getByRole('radiogroup', { name: 'Heure limite de paiement' })).getAllByRole('radio').map((r) => r.getAttribute('aria-label')))
      .toEqual(['12h', '18h', '20h', 'Minuit', 'Autre heure'])
  })

  it('jour limite au mois : grille 1 à 31 et « dernier jour » ; à la semaine : les 7 jours ; en jours : pas de jour limite', async () => {
    const { user } = afficher()
    await choisirObjectif(user, 'Tontine classique')
    await continuer(user)

    await choisirJourLimite(user, '5')
    expect(screen.getByRole('button', { name: 'Jour limite de paiement : Le 5 du mois' })).toBeInTheDocument()

    await retour(user)
    await choisir(user, 'Rythme des cotisations', 'Semaine')
    await continuer(user)
    // Le 5 du mois n'a plus de sens à la semaine : effacé
    expect(screen.getByRole('button', { name: 'Jour limite de paiement : Pas de jour fixe' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Jour limite de paiement :/ }))
    const grille = within(await screen.findByRole('dialog', { name: 'Jour limite de paiement' }))
    expect(grille.getAllByRole('radio')).toHaveLength(7)
    await user.click(grille.getByRole('radio', { name: 'dimanche' }))
    expect(screen.getByRole('button', { name: 'Jour limite de paiement : Le dimanche' })).toBeInTheDocument()

    await retour(user)
    await choisir(user, 'Rythme des cotisations', 'Jour')
    await continuer(user)
    expect(screen.queryByRole('button', { name: /^Jour limite de paiement :/ })).not.toBeInTheDocument()
  })

  it('heure limite en un clic ; « Autre heure » : grille d’heures et de minutes', async () => {
    const { user } = afficher()
    await choisirObjectif(user, 'Tontine classique')
    await continuer(user)

    expect(radio('Minuit')).toHaveAttribute('aria-checked', 'true')
    await user.click(radio('18h'))
    expect(radio('18h')).toHaveAttribute('aria-checked', 'true')

    await user.click(radio('Autre heure'))
    const fenetre = within(await screen.findByRole('dialog', { name: 'Autre heure limite' }))
    await user.click(fenetre.getByRole('radio', { name: '21h' }))
    await user.click(fenetre.getByRole('radio', { name: '30 minutes' }))
    expect(fenetre.getByText('Avant 21h30')).toBeInTheDocument()
    await user.click(fenetre.getByRole('button', { name: 'Valider' }))

    expect(radio('Autre heure')).toHaveAttribute('aria-checked', 'true')
    expect(radio('Autre heure')).toHaveTextContent('Avant 21h30')
  })

  it('épargne : dates, limite de paiement et règle de retrait sur le même écran ; contrôles des dates', async () => {
    const { user } = afficher()
    await choisirObjectif(user, 'Mariage')
    await continuer(user)

    expect(titreEcran()).toBe('Jusqu’à quand ?')
    expect(etape()).toBe('Étape 4 sur 9') // FR39 : deux écrans de moyens de paiement ; FR07 : écran de la caisse
    expect(screen.getByLabelText('Début')).toHaveValue('2026-11-20')
    expect(screen.getByRole('radiogroup', { name: 'Heure limite de paiement' })).toBeInTheDocument()
    expect(within(screen.getByRole('radiogroup', { name: 'Les membres peuvent-ils retirer leur argent avant la fin ?' })).getByRole('radio', { name: 'Oui' }))
      .toHaveAttribute('aria-checked', 'true')

    await continuer(user)
    expect((await screen.findAllByRole('alert'))[0]).toHaveTextContent('Indiquez la date de l\'événement.')
    fireEvent.change(screen.getByLabelText('Événement'), { target: { value: '2026-11-20' } })
    await continuer(user)
    expect((await screen.findAllByRole('alert'))[0]).toHaveTextContent('La date de l\'événement doit être après le début.')
    fireEvent.change(screen.getByLabelText('Événement'), { target: { value: '2027-06-15' } })
    await continuer(user)
    expect(titreEcran()).toBe('Votre commission')
  })
})

describe('FR38 — jackpot et réglages des tours', () => {
  it('jackpot, calendrier et « Recommandés / Personnaliser » (l’un sous l’autre) ; « Recommandés » mène à la commission', async () => {
    const { user } = afficher()
    await jusquAuJackpot(user)

    expect(titreEcran()).toBe('Le jackpot')
    expect(etape()).toBe('Étape 5 sur 10') // FR39 : deux écrans de moyens de paiement ; FR07 : écran de la caisse
    expect(principale().getByText('50.000F')).toBeInTheDocument()
    expect(radio('Recommandés')).toHaveAttribute('aria-checked', 'true')
    await continuer(user)
    expect(titreEcran()).toBe('Votre commission')
  })

  it('« Personnaliser » : gagnants (avec « Mixte »), ouverture des tours (explication de l’option choisie), remise ; 10 écrans', async () => {
    const { user } = afficher()
    await jusquAuJackpot(user)
    await choisir(user, 'Réglages des tours', 'Personnaliser')
    expect(etape()).toBe('Étape 5 sur 13') // FR39 : deux écrans de moyens de paiement ; FR07 : écran de la caisse
    await continuer(user)

    expect(titreEcran()).toBe('Qui reçoit le jackpot ?')
    const ordres = within(screen.getByRole('radiogroup', { name: 'Ordre des gagnants' }))
    expect(ordres.getAllByRole('radio').map((r) => r.getAttribute('aria-label'))).toEqual(['Ordre fixe', 'Tirage au sort', 'Je choisis', 'Mixte'])
    expect(ordres.getByRole('radio', { name: 'Mixte' })).toHaveTextContent('À chaque tour, vous choisissez : tirage ou votre choix.')
    expect(screen.queryByText('HYBRIDE')).not.toBeInTheDocument()
    await continuer(user)

    expect(titreEcran()).toBe('Comment s’ouvrent les tours ?')
    expect(radio('Tout seuls, à leur date')).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByText(/Chaque tour s’ouvre automatiquement à sa date de début/)).toBeInTheDocument()
    await user.click(radio('Je démarre, après la remise'))
    expect(screen.getByText(/un seul tour est ouvert à la fois/)).toBeInTheDocument()
    await continuer(user)

    expect(titreEcran()).toBe('Quand remettre le jackpot ?')
    expect(radio('À la fin du tour')).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'false')
    await continuer(user)
    expect(titreEcran()).toBe('Votre commission')
    expect(etape()).toBe('Étape 9 sur 13') // FR39 : deux écrans de moyens de paiement ; FR07 : écran de la caisse
  })

  it('revenir à « Recommandés » remet les réglages par défaut', async () => {
    const { user } = afficher()
    await jusquAuJackpot(user)
    await choisir(user, 'Réglages des tours', 'Personnaliser')
    await continuer(user)
    await user.click(radio('Tirage au sort'))
    await continuer(user)
    await user.click(radio('Je démarre chaque tour'))
    await retour(user)
    await retour(user)

    await choisir(user, 'Réglages des tours', 'Recommandés')
    await choisir(user, 'Réglages des tours', 'Personnaliser')
    await continuer(user)
    expect(radio('Ordre fixe')).toHaveAttribute('aria-checked', 'true')
    await continuer(user)
    expect(radio('Tout seuls, à leur date')).toHaveAttribute('aria-checked', 'true')
  })

  it('2 membres : un seul gagnant possible', async () => {
    const { user } = afficher()
    await choisirObjectif(user, 'Tontine classique')
    await continuer(user)
    for (let i = 0; i < 8; i++) await user.click(screen.getByRole('button', { name: 'Moins' })) // 2 membres
    await continuer(user)
    await choisir(user, 'Réglages des tours', 'Personnaliser')
    await continuer(user)

    expect(screen.getByRole('button', { name: 'Plus' })).toBeDisabled()
  })

  it('retour arrière : toutes les valeurs sont conservées', async () => {
    const { user } = afficher()
    await choisirObjectif(user, 'Tontine classique')
    await saisirPave(user, ['7', '000'])
    await choisir(user, 'Rythme des cotisations', 'Semaine')
    await continuer(user)
    await user.click(radio('20h'))
    await user.click(screen.getByRole('button', { name: 'Plus' }))
    await continuer(user)

    await retour(user)
    expect(principale().getByText('11')).toBeInTheDocument()
    expect(radio('20h')).toHaveAttribute('aria-checked', 'true')
    await retour(user)
    expect(principale().getByText('7.000F')).toBeInTheDocument()
    expect(radio('Semaine')).toHaveAttribute('aria-checked', 'true')
  })
})

describe('FR38 — commission', () => {
  async function jusquALaCommission(user: User) {
    await jusquAuJackpot(user)
    await continuer(user)
  }

  it('quatre grandes cartes avec un exemple calculé ; « Aucune » par défaut', async () => {
    const { user } = afficher()
    await jusquALaCommission(user)

    expect(etape()).toBe('Étape 6 sur 10') // FR39 : deux écrans de moyens de paiement ; FR07 : écran de la caisse
    const cartes = within(screen.getByRole('radiogroup', { name: 'Commission du gestionnaire' }))
    expect(cartes.getAllByRole('radio').map((r) => r.getAttribute('aria-label'))).toEqual(['Aucune', '% du jackpot', 'Frais fixes par tour', 'Frais d\'adhésion'])
    expect(cartes.getByRole('radio', { name: 'Aucune' })).toHaveAttribute('aria-checked', 'true')
    expect(cartes.getByRole('radio', { name: '% du jackpot' })).toHaveTextContent('ex. 5 % = 2.500F sur 50.000F')
    expect(cartes.getByRole('radio', { name: 'Frais fixes par tour' })).toHaveTextContent('ex. 1.000F à chaque remise')
    expect(cartes.getByRole('radio', { name: 'Frais d\'adhésion' })).toHaveTextContent('payés une fois à l’entrée')
    expect(screen.getByText('Vous ne prenez aucune commission. Vous pourrez en ajouter une dans les Réglages.')).toBeInTheDocument()
    expect(screen.queryByLabelText('Pavé numérique')).not.toBeInTheDocument()
  })

  it('type choisi : tuiles compactes, valeur au pavé sur le même écran, exemple recalculé ; « Aucune » revient aux grandes cartes', async () => {
    const { user } = afficher()
    await jusquALaCommission(user)
    await choisir(user, 'Commission du gestionnaire', '% du jackpot')

    expect(etape()).toBe('Étape 6 sur 10') // FR39 : deux écrans de moyens de paiement ; FR07 : écran de la caisse
    expect(radio('% du jackpot')).toHaveTextContent('% jackpot')
    const pave = within(screen.getByLabelText('Pavé numérique'))
    await user.click(pave.getByRole('button', { name: '2' }))
    await user.click(pave.getByRole('button', { name: ',' }))
    await user.click(pave.getByRole('button', { name: '5' }))
    expect(screen.getByRole('textbox', { name: 'Valeur de la commission' })).toHaveValue('2,5')
    expect(screen.getByText('Vous prenez 2.5 % du jackpot, soit 1.250F par tour.')).toBeInTheDocument()

    await choisir(user, 'Commission du gestionnaire', 'Aucune')
    expect(screen.queryByLabelText('Pavé numérique')).not.toBeInTheDocument()
    expect(radio('% du jackpot')).toHaveTextContent('ex. 5 % = 2.500F sur 50.000F')
  })

  it('valeur absente : message, on reste sur la commission', async () => {
    const { user } = afficher()
    await jusquALaCommission(user)
    await choisir(user, 'Commission du gestionnaire', 'Frais fixes par tour')
    await continuer(user)

    expect((await screen.findAllByRole('alert'))[0]).toHaveTextContent('Indiquez la commission, ou choisissez « Aucune ».')
    expect(titreEcran()).toBe('Votre commission')
  })
})

describe('FR38 — récapitulatif et nom', () => {
  it('rotative : les règles en tuiles, le total versé par membre, le nom et « + Description »', async () => {
    const { user } = afficher()
    await jusquAuJackpot(user)
    await continuer(user)
    await continuer(user)
    await passerMoyens(user) // FR39

    expect(titreEcran()).toBe('Récapitulatif')
    expect(etape()).toBe('Étape 10 sur 10') // FR39 : deux écrans de moyens de paiement ; FR07 : écran de la caisse
    const regles = within(screen.getByRole('region', { name: 'Règles de la tontine' }))
    const tuile = (label: string) => regles.getByText(label).closest('div')!
    expect(tuile('Cotisation')).toHaveTextContent('5.000FChaque mois')
    expect(tuile('À payer avant')).toHaveTextContent('Fin de chaque période')
    // Calendrier calculé par le backend (temporisé)
    await waitFor(() => expect(tuile('Début')).toHaveTextContent('20 nov1ʳᵉ cotisation dim. 20 déc'))
    expect(tuile('Durée')).toHaveTextContent('10 toursjusqu’au lun. 20 sept. 2027')
    expect(tuile('Jackpot')).toHaveTextContent('50.000F1 gagnant par tour')
    expect(tuile('Ordre des gagnants')).toHaveTextContent('Ordre fixetours ouverts à leur date')
    expect(tuile('Remise du jackpot')).toHaveTextContent('À la fin du tourpar vous')
    expect(tuile('Commission')).toHaveTextContent('AucuneVous ne prenez rien')
    expect(await regles.findByText('Chaque membre verse 50.000F en tout (10 tours) et reçoit une fois le jackpot de 50.000F.')).toBeInTheDocument()

    expect(screen.getByRole('textbox', { name: 'Nom de la tontine' })).toHaveValue('Ma tontine')
    expect(screen.queryByRole('textbox', { name: 'Description (facultatif)' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '+ Description' }))
    expect(screen.getByRole('textbox', { name: 'Description (facultatif)' })).toBeInTheDocument()
    expect(principal('Créer la tontine')).toBeEnabled()
  })

  it('épargne : date de l’événement et nombre de cotisations, règle de retrait, total versé', async () => {
    const { user } = afficher()
    await choisirObjectif(user, 'Mariage')
    await continuer(user)
    fireEvent.change(screen.getByLabelText('Événement'), { target: { value: '2027-06-15' } })
    await choisir(user, 'Les membres peuvent-ils retirer leur argent avant la fin ?', 'Non')
    await continuer(user)
    await continuer(user)
    await passerMoyens(user) // FR39

    expect(etape()).toBe('Étape 9 sur 9') // FR39 : deux écrans de moyens de paiement ; FR07 : écran de la caisse
    const regles = within(screen.getByRole('region', { name: 'Règles de la tontine' }))
    const tuile = (label: string) => regles.getByText(label).closest('div')!
    await waitFor(() => expect(tuile('Jusqu’au')).toHaveTextContent('15 juin 20277 cotisations'))
    expect(tuile('Retraits avant la fin')).toHaveTextContent('Nontout à la répartition finale')
    expect(regles.queryByText('Jackpot')).not.toBeInTheDocument()
    expect(regles.getByText(/^Chaque membre verse 35\.000F en tout\. À la fin, chacun récupère ce qu'il a cotisé pour la cérémonie\.$/)).toBeInTheDocument()
  })

  it('nom trop court : message à la création, rien n’est envoyé', async () => {
    const { user } = afficher()
    await jusquAuJackpot(user)
    await continuer(user)
    await continuer(user)
    await passerMoyens(user) // FR39
    await user.clear(screen.getByRole('textbox', { name: 'Nom de la tontine' }))
    await user.type(screen.getByRole('textbox', { name: 'Nom de la tontine' }), 'A')
    await user.click(principal('Créer la tontine'))

    expect((await screen.findAllByRole('alert'))[0]).toHaveTextContent('Le nom doit faire au moins 2 caractères.')
    expect(titreEcran()).toBe('Récapitulatif')
  })
})
