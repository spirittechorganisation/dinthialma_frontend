/**
 * FR39 — Règles des moyens de paiement et de réception (B57, B58), sans aucun taux en dur :
 * les montants viennent du backend, ce module ne fait que choisir et présenter.
 */
import { describe, it, expect } from 'vitest'
import {
  moyensAcceptes, moyensProposes, moyenRemiseEffectif, numeroDuMoyen, listeMoyens,
  numeroValide, normaliserNumero, champsMoyensCreation, remiseDe, montantAEnvoyerDe,
} from './moyensPaiement'

describe('moyensAcceptes (cotisations)', () => {
  it('renvoie les moyens de la tontine, dans l’ordre Espèces, Wave, Orange Money', () => {
    expect(moyensAcceptes({ moyensPaiement: ['ORANGE_MONEY', 'CASH'] })).toEqual(['CASH', 'ORANGE_MONEY'])
  })
  it('renvoie les espèces seules quand la réponse n’a pas de moyens (ancien comportement)', () => {
    expect(moyensAcceptes({})).toEqual(['CASH'])
    expect(moyensAcceptes({ moyensPaiement: [] })).toEqual(['CASH'])
    expect(moyensAcceptes(null)).toEqual(['CASH'])
  })
})

describe('moyensProposes (réception)', () => {
  it('renvoie les moyens proposés par la tontine', () => {
    expect(moyensProposes({ moyensRemise: ['WAVE'] })).toEqual(['WAVE'])
  })
  it('renvoie les trois moyens quand la réponse n’en a pas (défaut du backend)', () => {
    expect(moyensProposes({})).toEqual(['CASH', 'WAVE', 'ORANGE_MONEY'])
  })
})

describe('moyenRemiseEffectif', () => {
  it('garde le moyen préféré s’il est proposé', () => {
    expect(moyenRemiseEffectif('WAVE', ['CASH', 'WAVE'])).toBe('WAVE')
  })
  it('sans préféré : espèces si proposées', () => {
    expect(moyenRemiseEffectif(null, ['WAVE', 'CASH'])).toBe('CASH')
  })
  it('sans préféré ni espèces : le premier moyen proposé', () => {
    expect(moyenRemiseEffectif(undefined, ['ORANGE_MONEY', 'WAVE'])).toBe('ORANGE_MONEY')
  })
  it('un préféré qui n’est plus proposé est ignoré', () => {
    expect(moyenRemiseEffectif('WAVE', ['CASH', 'ORANGE_MONEY'])).toBe('CASH')
  })
})

describe('numéros et montants par moyen', () => {
  const t = { numeroWave: '770000001', numeroOrangeMoney: '780000002', montantAEnvoyer: { CASH: 5000, WAVE: 5000, ORANGE_MONEY: 5040 } }
  it('renvoie le numéro du gestionnaire pour Wave et Orange Money, rien pour les espèces', () => {
    expect(numeroDuMoyen(t, 'WAVE')).toBe('770000001')
    expect(numeroDuMoyen(t, 'ORANGE_MONEY')).toBe('780000002')
    expect(numeroDuMoyen(t, 'CASH')).toBeNull()
  })
  it('renvoie la somme à envoyer donnée par le backend', () => {
    expect(montantAEnvoyerDe(t, 'ORANGE_MONEY')).toBe(5040)
    expect(montantAEnvoyerDe({}, 'ORANGE_MONEY')).toBeNull()
  })
  it('remiseDe trouve la ligne d’un moyen', () => {
    const liste = [{ moyen: 'WAVE' as const, montantBrut: 50000, frais: 500, montantVerse: 49500, fraisRetraitMembre: 0 }]
    expect(remiseDe(liste, 'WAVE')?.montantVerse).toBe(49500)
    expect(remiseDe(liste, 'CASH')).toBeNull()
    expect(remiseDe(undefined, 'CASH')).toBeNull()
  })
})

describe('listeMoyens', () => {
  it('écrit les moyens en français', () => {
    expect(listeMoyens(['CASH'])).toBe('Espèces')
    expect(listeMoyens(['CASH', 'WAVE'])).toBe('Espèces et Wave')
    expect(listeMoyens(['ORANGE_MONEY', 'CASH', 'WAVE'])).toBe('Espèces, Wave et Orange Money')
  })
})

describe('numéros de réception', () => {
  it('accepte 8 à 15 chiffres, espaces et « + » ignorés', () => {
    expect(numeroValide('77 000 00 01')).toBe(true)
    expect(numeroValide('+221770000001')).toBe(true)
    expect(numeroValide('1234567')).toBe(false)
    expect(numeroValide('1234567890123456')).toBe(false)
    expect(numeroValide('')).toBe(false)
  })
  it('normalise en chiffres seuls', () => {
    expect(normaliserNumero(' +221 77 000 00 01 ')).toBe('221770000001')
  })
})

describe('champsMoyensCreation (corps de POST /v1/tontines)', () => {
  const tel = '770000001'
  it('n’envoie rien avec les choix par défaut (trois moyens, numéros du compte) : corps inchangé', () => {
    expect(champsMoyensCreation({
      moyensPaiement: ['CASH', 'WAVE', 'ORANGE_MONEY'], moyensRemise: ['CASH', 'WAVE', 'ORANGE_MONEY'],
      numeroWave: tel, numeroOrangeMoney: tel,
    }, tel)).toEqual({})
  })
  it('envoie les moyens choisis quand ils diffèrent des trois', () => {
    expect(champsMoyensCreation({
      moyensPaiement: ['CASH'], moyensRemise: ['WAVE', 'CASH'], numeroWave: tel, numeroOrangeMoney: tel,
    }, tel)).toEqual({ moyensPaiement: ['CASH'], moyensRemise: ['CASH', 'WAVE'] })
  })
  it('envoie un numéro modifié, seulement si son moyen est accepté', () => {
    expect(champsMoyensCreation({
      moyensPaiement: ['CASH', 'WAVE', 'ORANGE_MONEY'], moyensRemise: ['CASH', 'WAVE', 'ORANGE_MONEY'],
      numeroWave: '78 000 00 03', numeroOrangeMoney: tel,
    }, tel)).toEqual({ numeroWave: '780000003' })
    expect(champsMoyensCreation({
      moyensPaiement: ['CASH', 'ORANGE_MONEY'], moyensRemise: ['CASH', 'WAVE', 'ORANGE_MONEY'],
      numeroWave: '780000003', numeroOrangeMoney: tel,
    }, tel)).toEqual({ moyensPaiement: ['CASH', 'ORANGE_MONEY'] })
  })
})
