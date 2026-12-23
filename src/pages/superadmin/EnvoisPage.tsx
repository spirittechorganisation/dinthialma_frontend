/**
 * FR47 — Console SUPER_ADMIN : journal des envois WhatsApp / SMS (B59 R6, GET /v1/admin/envois).
 * Un essai par ligne, plus récents d'abord : destinataire (nom et numéro masqués tels que renvoyés), message,
 * canal, statut, erreur courte, durée. Jamais le texte du message.
 * Filtres cumulables côté serveur : statut (plusieurs), canal, famille, numéro, période (jour de Dakar).
 * Raccourci « Échecs d'aujourd'hui » (?statut=ECHEC&du=aujourd'hui) ; `?vue=echecs` l'ouvre directement.
 */
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AlertTriangle, Search, X } from 'lucide-react'
import { AppLayout } from '@/components/layout/AppLayout'
import { PageHeader } from '@/components/layout/PageHeader'
import { Table, type Column } from '@/components/ui/Table'
import { Select } from '@/components/ui/Select'
import { ChipRow, FilterChip } from '@/components/ui/ChipRow'
import { QueryError } from '@/components/shared/QueryError'
import { useEnvois } from '@/hooks/useEnvois'
import { formatDateHeure } from '@/lib/format'
import {
  LIBELLE_CANAL_ENVOI, LIBELLE_FAMILLE_ENVOI, LIBELLE_STATUT_ENVOI, LIBELLE_TYPE_ENVOI, PERIODES_ENVOIS, STYLE_STATUT_ENVOI,
  bornesEnvois, type PeriodeEnvois,
} from '@/lib/envois'
import {
  CANAUX_ENVOI, FAMILLES_ENVOI, STATUTS_ENVOI, type CanalEnvoi, type EnvoiMessage, type FamilleEnvoi, type FiltresEnvois,
  type StatutEnvoi,
} from '@/types/envoi'

const PAGE_SIZE = 20

export function EnvoisPage() {
  const [params] = useSearchParams()
  const echecsAuDepart = params.get('vue') === 'echecs'
  const [page, setPage] = useState(0)
  const [statuts, setStatuts] = useState<StatutEnvoi[]>(echecsAuDepart ? ['ECHEC'] : [])
  const [canal, setCanal] = useState<CanalEnvoi | ''>('')
  const [famille, setFamille] = useState<FamilleEnvoi | ''>('')
  const [periode, setPeriode] = useState<PeriodeEnvois>(echecsAuDepart ? 'AUJOURDHUI' : 'TOUT')
  const [saisie, setSaisie] = useState<{ du?: string; au?: string }>({})
  const [champNumero, setChampNumero] = useState('')
  const [telephone, setTelephone] = useState('')

  const filtres: FiltresEnvois = {
    statut: [...statuts].sort(),
    canal: canal || undefined,
    famille: famille || undefined,
    telephone: telephone || undefined,
    ...bornesEnvois(periode, saisie),
  }
  const { data, isLoading, isError, error, refetch, isFetching } = useEnvois(filtres, page, PAGE_SIZE)

  // Tout changement de filtre ramène à la première page
  const filtrer = (changer: () => void) => { changer(); setPage(0) }
  const basculerStatut = (s: StatutEnvoi) => filtrer(() => setStatuts((l) => (l.includes(s) ? l.filter((x) => x !== s) : [...l, s])))

  const echecsDuJour = statuts.length === 1 && statuts[0] === 'ECHEC' && periode === 'AUJOURDHUI' && !canal && !famille && !telephone
  const filtresActifs = statuts.length > 0 || !!canal || !!famille || !!telephone || periode !== 'TOUT'
  const toutAfficher = () => filtrer(() => {
    setStatuts([]); setCanal(''); setFamille(''); setPeriode('TOUT'); setSaisie({}); setChampNumero(''); setTelephone('')
  })
  const voirEchecsDuJour = () => filtrer(() => {
    setStatuts(['ECHEC']); setCanal(''); setFamille(''); setPeriode('AUJOURDHUI'); setChampNumero(''); setTelephone('')
  })

  const colonnes: Column<EnvoiMessage>[] = [
    { key: 'createdAt', header: 'Date', render: (e) => <span className="tabular whitespace-nowrap">{formatDateHeure(e.createdAt)}</span> },
    {
      key: 'destinataire',
      header: 'Destinataire',
      render: (e) => (
        <div className="min-w-0">
          <p className="font-semibold text-neutral-900 truncate">{e.nomComplet || 'Destinataire inconnu'}</p>
          {e.telephone && <p className="text-xs text-neutral-500 tabular">{e.telephone}</p>}
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Message',
      render: (e) => (
        <div className="min-w-0">
          <p className="text-neutral-900">{LIBELLE_TYPE_ENVOI[e.type] ?? e.type}</p>
          <p className="text-xs text-neutral-500">
            {LIBELLE_CANAL_ENVOI[e.canal] ?? e.canal}{e.famille ? ` · ${LIBELLE_FAMILLE_ENVOI[e.famille] ?? e.famille}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'statut',
      header: 'Statut',
      render: (e) => (
        <div className="min-w-0">
          <span className={`inline-block text-xs font-semibold px-2 py-0.5 rounded-full ${STYLE_STATUT_ENVOI[e.statut] ?? 'bg-neutral-100 text-neutral-600'}`}>
            {LIBELLE_STATUT_ENVOI[e.statut] ?? e.statut}
          </span>
          {e.erreur && <p className="mt-0.5 text-xs text-red-700 break-all">{e.erreur}</p>}
        </div>
      ),
    },
    { key: 'dureeMs', header: 'Durée', hideOnMobile: true, render: (e) => (e.dureeMs != null ? <span className="tabular">{e.dureeMs} ms</span> : '—') },
  ]

  const total = data?.totalElements
  return (
    <AppLayout>
      <PageHeader
        title="Envois WhatsApp et SMS"
        description={total != null ? `${total} essai${total > 1 ? 's' : ''} d’envoi` : 'Journal des essais d’envoi'}
      />

      <div className="space-y-3 mb-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-pressed={echecsDuJour}
            onClick={echecsDuJour ? toutAfficher : voirEchecsDuJour}
            className={`h-10 px-4 rounded-full text-sm font-semibold inline-flex items-center gap-2 ${
              echecsDuJour ? 'bg-red-600 text-white' : 'bg-red-50 text-red-700 hover:bg-red-100'
            }`}
          >
            <AlertTriangle size={16} /> Échecs d’aujourd’hui
          </button>
          {filtresActifs && (
            <button type="button" onClick={toutAfficher} className="h-10 px-3 rounded-full text-sm font-semibold text-neutral-600 inline-flex items-center gap-1 hover:bg-black/5">
              <X size={16} /> Tout afficher
            </button>
          )}
        </div>

        <div role="group" aria-label="Statut">
          <ChipRow>
            {STATUTS_ENVOI.map((s) => (
              <FilterChip key={s} label={LIBELLE_STATUT_ENVOI[s]} actif={statuts.includes(s)} onClick={() => basculerStatut(s)} />
            ))}
          </ChipRow>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <Select
            label="Canal"
            value={canal}
            onChange={(e) => filtrer(() => setCanal(e.target.value as CanalEnvoi | ''))}
            options={[{ value: '', label: 'Tous' }, ...CANAUX_ENVOI.map((c) => ({ value: c, label: LIBELLE_CANAL_ENVOI[c] }))]}
          />
          <Select
            label="Famille"
            value={famille}
            onChange={(e) => filtrer(() => setFamille(e.target.value as FamilleEnvoi | ''))}
            options={[{ value: '', label: 'Toutes' }, ...FAMILLES_ENVOI.map((f) => ({ value: f, label: LIBELLE_FAMILLE_ENVOI[f] }))]}
          />
          <div className="col-span-2 sm:col-span-1">
            <Select
              label="Période"
              value={periode}
              onChange={(e) => filtrer(() => setPeriode(e.target.value as PeriodeEnvois))}
              options={PERIODES_ENVOIS}
            />
          </div>
        </div>

        {periode === 'PERSONNALISEE' && (
          <div className="grid grid-cols-2 gap-3">
            {(['du', 'au'] as const).map((borne) => (
              <label key={borne} className="block">
                <span className="block text-sm font-medium text-neutral-700 mb-1.5">{borne === 'du' ? 'Du' : 'Au'}</span>
                <input
                  type="date"
                  value={saisie[borne] ?? ''}
                  onChange={(e) => filtrer(() => setSaisie((s) => ({ ...s, [borne]: e.target.value })))}
                  className="w-full h-12 px-3 rounded-xl border border-neutral-200 bg-white text-[15px]"
                />
              </label>
            ))}
          </div>
        )}

        <form
          role="search"
          onSubmit={(e) => { e.preventDefault(); filtrer(() => setTelephone(champNumero.trim())) }}
          className="flex items-end gap-2"
        >
          <label className="flex-1 min-w-0">
            <span className="block text-sm font-medium text-neutral-700 mb-1.5">Numéro du destinataire</span>
            <input
              type="search"
              inputMode="tel"
              value={champNumero}
              onChange={(e) => {
                setChampNumero(e.target.value)
                if (!e.target.value && telephone) filtrer(() => setTelephone(''))
              }}
              placeholder="ex. 77 000 00 00"
              className="w-full h-12 px-4 rounded-xl border border-neutral-200 bg-white text-[15px]"
            />
          </label>
          <button type="submit" aria-label="Chercher" className="h-12 w-12 rounded-xl bg-primary-700 text-white inline-flex items-center justify-center hover:bg-primary-800">
            <Search size={18} />
          </button>
        </form>
      </div>

      {isError ? (
        <div className="bg-white rounded-2xl border border-neutral-100">
          <QueryError error={error} onRetry={() => refetch()} />
        </div>
      ) : (
        <div className={isFetching && !isLoading ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
          <Table
            columns={colonnes}
            data={data?.content ?? []}
            isLoading={isLoading}
            emptyMessage={echecsDuJour ? 'Aucun échec aujourd’hui' : filtresActifs ? 'Aucun envoi pour ces filtres' : 'Aucun envoi dans le journal'}
            page={page}
            totalPages={data?.totalPages}
            totalElements={data?.totalElements}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </div>
      )}
    </AppLayout>
  )
}
