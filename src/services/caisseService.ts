/**
 * Caisse de la tontine (B29 lot 1) : soldes, journal des mouvements, export CSV.
 * Membre sans le droit de voir la caisse : 403 CAISSE_NON_VISIBLE.
 */
import api from './api'
import { CustomResponse, PageResponse, RawPage, toPage } from '@/types/common'
import type { Caisse, FiltresMouvements, MouvementCaisse } from '@/types/caisse'
import { telechargerCsv } from '@/lib/exportCsv'

/** Paramètres de filtre (type répété : type=A&type=B) ; vides omis */
function parametres(f: FiltresMouvements) {
  return { type: f.type?.length ? f.type : undefined, du: f.du || undefined, au: f.au || undefined }
}

export const caisseService = {
  lire: async (tontineId: string): Promise<Caisse> => {
    const response = await api.get<CustomResponse<Caisse>>(`/v1/tontines/${tontineId}/caisse`)
    return response.data.data
  },

  /** Journal, plus récents d'abord */
  mouvements: async (tontineId: string, filtres: FiltresMouvements, page = 0, size = 20): Promise<PageResponse<MouvementCaisse>> => {
    const response = await api.get<CustomResponse<RawPage<MouvementCaisse>>>(`/v1/tontines/${tontineId}/caisse/mouvements`, {
      params: { ...parametres(filtres), page, size },
    })
    return toPage(response.data.data)
  },

  /** CSV des mouvements, mêmes filtres que la liste */
  exporter: (tontineId: string, filtres: FiltresMouvements, nomRepli: string): Promise<void> =>
    telechargerCsv(`/v1/tontines/${tontineId}/caisse/mouvements/export`, parametres(filtres), nomRepli),
}
