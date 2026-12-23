/**
 * FR46 — Envoi du cahier (B41 lot 3) : multipart, champ `fichier`, `?simulation=true` pour la vérification.
 * (jsdom ne transmet pas le contenu d'un fichier jusqu'à MSW : le corps est vérifié ici, avant l'envoi.)
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import api from './api'
import { repriseService } from './repriseService'

afterEach(() => { vi.restoreAllMocks() })

function espion() {
  return vi.spyOn(api, 'post').mockResolvedValue({ data: { data: { simulation: true } } })
}

describe('FR46 repriseService.importer', () => {
  const fichier = new File(['telephone;date;montant;note\n'], 'cahier.csv', { type: 'text/csv' })

  it('simulation : fichier dans le champ « fichier », simulation=true, en multipart', async () => {
    const post = espion()
    await repriseService.importer('t1', fichier, true)

    const [url, corps, config] = post.mock.calls[0]
    expect(url).toBe('/v1/tontines/t1/reprise/import')
    expect((corps as FormData).get('fichier')).toBeInstanceOf(File)
    expect(((corps as FormData).get('fichier') as File).name).toBe('cahier.csv')
    expect(config?.params).toEqual({ simulation: true })
    expect(config?.headers).toEqual({ 'Content-Type': 'multipart/form-data' })
  })

  it('import : sans paramètre simulation', async () => {
    const post = espion()
    await repriseService.importer('t1', fichier, false)
    expect(post.mock.calls[0][2]?.params).toBeUndefined()
  })
})
