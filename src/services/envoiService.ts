/**
 * Journal des envois WhatsApp / SMS (B59 R6), SUPER_ADMIN : plus récents d'abord.
 */
import api from './api'
import { CustomResponse, PageResponse, RawPage, toPage } from '@/types/common'
import type { EnvoiMessage, FiltresEnvois } from '@/types/envoi'

/** statut répété (statut=ECHEC&statut=IGNORE) ; valeurs vides omises */
function parametres(f: FiltresEnvois) {
  return {
    statut: f.statut?.length ? f.statut : undefined,
    canal: f.canal || undefined,
    famille: f.famille || undefined,
    telephone: f.telephone?.trim() || undefined,
    du: f.du || undefined,
    au: f.au || undefined,
  }
}

export const envoiService = {
  lister: async (filtres: FiltresEnvois, page = 0, size = 20): Promise<PageResponse<EnvoiMessage>> => {
    const response = await api.get<CustomResponse<RawPage<EnvoiMessage>>>('/v1/admin/envois', {
      params: { ...parametres(filtres), page, size },
    })
    return toPage(response.data.data)
  },
}
