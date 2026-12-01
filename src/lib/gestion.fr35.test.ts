/** FR35 — « À valider » compte aussi les demandes de retrait (retraitsEnAttente de my-dashboard). */
import { describe, it, expect } from 'vitest'
import { aValiderDe, totalAValider } from './gestion'
import type { GestionSummary } from '@/types/me'

const resume = { totalCotisationsEnAttente: 3, totalDemandesEnAttente: 1, tontines: [{ retraitsEnAttente: 2 }, { retraitsEnAttente: 0 }] } as unknown as GestionSummary

describe('FR35 lib/gestion', () => {
  it('total : paiements + adhésions + demandes de retrait', () => {
    expect(totalAValider(resume)).toBe(6)
    expect(totalAValider(undefined)).toBe(0)
  })

  it('par tontines : paiements + adhésions + demandes de retrait', () => {
    expect(aValiderDe([
      { cotisationsEnAttente: 2, demandesEnAttente: 1, retraitsEnAttente: 1 },
      { cotisationsEnAttente: 0, demandesEnAttente: 0, retraitsEnAttente: 3 },
    ])).toBe(7)
  })
})
