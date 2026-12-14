/**
 * A3 — Paramètres (gabarit « Paramètres » de Wave) : sections Compte · Partager · Aide · Sécurité · Application.
 * Remplace l'ancienne page Profil.
 */
import { useId, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { clsx } from 'clsx'
import {
  User, Phone, Users2, Share2, HelpCircle, KeyRound, Lock, EyeOff, Download, LogOut, ChevronRight, ShieldCheck, Smartphone, QrCode, MessageCircle, Mail,
} from 'lucide-react'
import { ScreenHeader } from '@/components/layout/ScreenHeader'
import { InitialsAvatar } from '@/components/ui/Section'
import { Modal } from '@/components/ui/Modal'
import { useAuth } from '@/hooks/useAuth'
import { useMesRoles } from '@/hooks/useMe'
import { useLocalPreference } from '@/hooks/useLocalPreference'
import { useOnline } from '@/hooks/useOnline'
import { usePWA } from '@/hooks/usePWA'
import { userService } from '@/services/userService'
import { securiteService } from '@/services/securiteService'
import { useRegenererMonQr } from '@/hooks/useQr'
import { usePublicConfig } from '@/hooks/usePublicConfig'
import { InstallSheet } from '@/components/shared/InstallSheet'
import { formatDateHeure } from '@/lib/format'
import { clearAll } from '@/lib/tokenStorage'
import { formatPhoneLocal, toLocalPhone } from '@/lib/phone'
import { messageErreur } from '@/lib/apiError'
import { getAppareilId } from '@/lib/appareil'
import { erreurOtp, compteARebours, finAttente } from '@/lib/securite'
import { useCompteARebours } from '@/hooks/useCompteARebours'
import type { SessionAppareil } from '@/services/securiteService'
import { jeCotise, jeGere } from '@/types/me'

type Feuille = 'infos' | 'numero' | 'motdepasse' | 'sessions' | 'qr' | 'aide' | 'deconnexion' | 'changer' | 'installer' | null

export function ParametresPage() {
  const navigate = useNavigate()
  const online = useOnline()
  const { logout, logoutComplet } = useAuth()
  const roles = useMesRoles()
  const { modeInstall } = usePWA()
  const [hiddenPref, setHiddenPref] = useLocalPreference<'0' | '1'>('dinthialma_hide_amount', '0', ['0', '1'] as const)
  const [feuille, setFeuille] = useState<Feuille>(null)
  const { mutate: regenererQr, isPending: regenerationQr } = useRegenererMonQr()
  const { data: config } = usePublicConfig()
  const { data: profil, isLoading } = useQuery({ queryKey: ['profile'], queryFn: () => userService.getProfile() })

  const nom = profil ? `${profil.firstName} ${profil.lastName}`.trim() : ''
  const nbGere = roles.tontines.filter(jeGere).length
  const nbCotise = roles.tontines.filter(jeCotise).length
  const resume = [
    nbGere ? `Gestionnaire de ${nbGere} tontine${nbGere > 1 ? 's' : ''}` : null,
    nbCotise ? `Membre de ${nbCotise}` : null,
  ].filter(Boolean).join(' · ')

  return (
    <div className="min-h-[100dvh] bg-[#f2f3f5]">
      <ScreenHeader title="Paramètres" />
      <main className="px-4 pb-10 max-w-lg mx-auto space-y-5">
        <section className="bg-white rounded-3xl shadow-sm p-5 flex items-center gap-4">
          {isLoading ? (
            <span className="w-16 h-16 rounded-full bg-neutral-100 animate-pulse" />
          ) : (
            <InitialsAvatar name={nom || '?'} size={64} />
          )}
          <div className="min-w-0">
            <p className="text-lg font-bold text-neutral-900 truncate">{nom || '—'}</p>
            <p className="text-sm text-neutral-500">{formatPhoneLocal(profil?.phone)}</p>
            {resume && <p className="text-sm text-neutral-600 mt-0.5">{resume}</p>}
            {profil?.pinConfigured && (
              <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-primary-50 px-2 py-0.5 text-[11px] font-semibold text-primary-800">
                <ShieldCheck size={12} /> Code secret actif
              </span>
            )}
          </div>
        </section>

        <Section titre="Compte">
          <Ligne icon={<User size={20} />} label="Mes informations" onClick={() => setFeuille('infos')} />
          <Ligne icon={<Phone size={20} />} label="Numéro de téléphone" valeur={formatPhoneLocal(profil?.phone)} onClick={() => setFeuille('numero')} />
          <Ligne icon={<Users2 size={20} />} label="Changer de compte" onClick={() => setFeuille('changer')} />
        </Section>

        <Section titre="Partager">
          <Ligne icon={<Share2 size={20} />} label="Inviter un proche à rejoindre Dinthialma" onClick={() => navigate('/partager')} />
        </Section>

        <Section titre="Aide">
          <Ligne icon={<HelpCircle size={20} />} label="Comment ça marche" onClick={() => setFeuille('aide')} />
          {config?.supportWhatsapp && (
            <Ligne icon={<MessageCircle size={20} />} label="Contacter l'assistance sur WhatsApp"
              onClick={() => window.open(`https://wa.me/${config.supportWhatsapp!.replace(/\D/g, '')}`, '_blank', 'noopener')} />
          )}
          {config?.supportEmail && (
            <Ligne icon={<Mail size={20} />} label="Écrire à l'assistance" valeur={config.supportEmail}
              onClick={() => { window.location.href = `mailto:${config.supportEmail}` }} />
          )}
        </Section>

        <Section titre="Sécurité">
          <Ligne icon={<KeyRound size={20} />} label={profil?.pinConfigured ? 'Modifier mon code secret' : 'Créer mon code secret'} onClick={() => navigate('/pin/setup')} />
          <Ligne icon={<Lock size={20} />} label="Modifier mon mot de passe" onClick={() => setFeuille('motdepasse')} />
          <Ligne icon={<Smartphone size={20} />} label="Appareils connectés" onClick={() => setFeuille('sessions')} />
          <Ligne icon={<QrCode size={20} />} label="Régénérer mon QR membre" onClick={() => setFeuille('qr')} />
        </Section>

        <Section titre="Application">
          <label className="flex items-center gap-3 px-4 min-h-[56px]">
            <span className="text-neutral-600"><EyeOff size={20} /></span>
            <span className="flex-1 text-[15px] text-neutral-800">Masquer les montants</span>
            <input
              type="checkbox"
              checked={hiddenPref === '1'}
              onChange={(e) => setHiddenPref(e.target.checked ? '1' : '0')}
              className="w-6 h-6 accent-primary-700"
            />
          </label>
          {modeInstall !== 'installed' && (
            <Ligne
              icon={<Download size={20} />}
              label="Installer l'application"
              onClick={() => setFeuille('installer')}
            />
          )}
          <Ligne icon={<LogOut size={20} />} label="Se déconnecter" danger onClick={() => setFeuille('deconnexion')} />
        </Section>

        {/* FR40 : version et build, pour vérifier sur un téléphone qu'il a bien la dernière */}
        <p className="text-center text-xs text-neutral-400">
          Dinthialma · version {__APP_VERSION__} — build du {formatDateHeure(__BUILD_DATE__)}
          {__BUILD_COMMIT__ ? ` (${__BUILD_COMMIT__})` : ''}
        </p>
      </main>

      {/* Mes informations */}
      {feuille === 'infos' && profil && (
        <InfosSheet
          initial={{ firstName: profil.firstName, lastName: profil.lastName, email: profil.email ?? '' }}
          onClose={() => setFeuille(null)}
          online={online}
        />
      )}
      {feuille === 'numero' && <NumeroSheet onClose={() => setFeuille(null)} online={online} />}
      {feuille === 'motdepasse' && <MotDePasseSheet onClose={() => setFeuille(null)} online={online} />}
      {feuille === 'sessions' && <SessionsSheet onClose={() => setFeuille(null)} online={online} />}

      <Modal isOpen={feuille === 'aide'} onClose={() => setFeuille(null)} title="Comment ça marche" size="sm">
        <ol className="space-y-4">
          {[
            ['Rejoignez ou créez', 'Un proche vous ajoute avec votre numéro, ou vous créez votre tontine.'],
            ['Cotisez à chaque tour', 'Payez par Wave, Orange Money, Free Money ou en espèces, puis appuyez sur « J\'ai payé ».'],
            ['Le gestionnaire valide', 'Vous recevez une alerte et un reçu.'],
            ['Recevez le jackpot', 'Quand vient votre tour, la cagnotte est pour vous.'],
          ].map(([t, d], i) => (
            <li key={t} className="flex gap-3">
              <span className="w-8 h-8 rounded-full bg-primary-700 text-white font-bold flex items-center justify-center flex-shrink-0">{i + 1}</span>
              <span><b className="block text-neutral-900">{t}</b><span className="text-sm text-neutral-600">{d}</span></span>
            </li>
          ))}
        </ol>
      </Modal>

      <InstallSheet isOpen={feuille === 'installer'} onClose={() => setFeuille(null)} />

      <Modal isOpen={feuille === 'qr'} onClose={() => setFeuille(null)} title="Régénérer mon QR ?" size="sm">
        <p className="text-neutral-600">Utile si une photo de votre QR a circulé : l'ancien QR ne fonctionnera plus.</p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button onClick={() => setFeuille(null)} className="h-12 rounded-full bg-neutral-100 font-semibold">Annuler</button>
          <button
            onClick={() => regenererQr(undefined, {
              onSuccess: () => { toast.success('Nouveau QR créé'); setFeuille(null) },
              onError: (err) => toast.error(messageErreur(err, 'La régénération a échoué.')),
            })}
            disabled={regenerationQr || !online}
            className="h-12 rounded-full bg-primary-700 text-white font-bold disabled:opacity-50"
          >
            {regenerationQr ? '…' : 'Régénérer'}
          </button>
        </div>
      </Modal>

      <Modal isOpen={feuille === 'changer'} onClose={() => setFeuille(null)} title="Changer de compte ?" size="sm">
        <p className="text-neutral-600">Vous serez déconnecté et cet appareil sera oublié. Vous pourrez vous connecter avec un autre numéro.</p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button onClick={() => setFeuille(null)} className="h-12 rounded-full bg-neutral-100 font-semibold">Annuler</button>
          <button onClick={() => logoutComplet()} className="h-12 rounded-full bg-primary-700 text-white font-bold">Changer</button>
        </div>
      </Modal>

      <Modal isOpen={feuille === 'deconnexion'} onClose={() => setFeuille(null)} title="Se déconnecter" size="sm">
        <div className="space-y-3">
          <button onClick={() => logout()} className="w-full rounded-2xl border-2 border-neutral-200 p-4 text-left">
            <b className="block text-neutral-900">Garder cet appareil</b>
            <span className="text-sm text-neutral-600">Vous reviendrez avec votre code secret.</span>
          </button>
          <button onClick={() => logoutComplet()} className="w-full rounded-2xl border-2 border-red-200 p-4 text-left">
            <b className="block text-red-700">Se déconnecter de cet appareil</b>
            <span className="text-sm text-neutral-600">Recommandé sur un téléphone partagé : le code secret ne fonctionnera plus ici, il faudra votre mot de passe.</span>
          </button>
        </div>
      </Modal>
    </div>
  )
}

// ─── Feuilles ────────────────────────────────────────────────────────────────

const champ = 'mt-1 w-full h-12 px-4 rounded-2xl bg-neutral-100 text-[16px] outline-none focus:ring-2 focus:ring-primary-600'

function InfosSheet({ initial, onClose, online }: { initial: { firstName: string; lastName: string; email: string }; onClose: () => void; online: boolean }) {
  const qc = useQueryClient()
  const [v, setV] = useState(initial)
  const erreurs = {
    firstName: v.firstName.trim().length < 2 ? 'Au moins 2 caractères' : v.firstName.trim().length > 50 ? '50 caractères maximum' : null,
    lastName: v.lastName.trim().length < 2 ? 'Au moins 2 caractères' : v.lastName.trim().length > 50 ? '50 caractères maximum' : null,
    email: v.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email) ? 'Email invalide' : null,
  }
  const invalide = Object.values(erreurs).some(Boolean)
  // FR41 : erreurs sorties du libellé (elles entraient dans le nom du champ) et reliées au champ
  const id = useId()
  const aideErreur = (k: keyof typeof erreurs) => erreurs[k]
    ? { 'aria-invalid': true as const, 'aria-describedby': `${id}-${k}-erreur` }
    : {}
  const { mutate, isPending } = useMutation({
    mutationFn: () => userService.updateProfile({ firstName: v.firstName.trim(), lastName: v.lastName.trim(), email: v.email.trim() || undefined }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['profile'] }); toast.success('Enregistré'); onClose() },
    onError: () => toast.error("L'enregistrement a échoué"),
  })
  return (
    <Modal isOpen onClose={onClose} title="Mes informations" size="sm">
      <div className="space-y-3">
        {(['firstName', 'lastName'] as const).map((k) => (
          <div key={k}>
            <label className="block">
              <span className="text-sm font-semibold text-neutral-700">{k === 'firstName' ? 'Prénom' : 'Nom'}</span>
              <input value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} autoCapitalize="words" className={champ} {...aideErreur(k)} />
            </label>
            {erreurs[k] && <span id={`${id}-${k}-erreur`} className="text-sm text-red-700">{erreurs[k]}</span>}
          </div>
        ))}
        <div>
          <label className="block">
            <span className="text-sm font-semibold text-neutral-700">Email (facultatif)</span>
            <input value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} type="email" inputMode="email" className={champ} {...aideErreur('email')} />
          </label>
          {erreurs.email && <span id={`${id}-email-erreur`} className="text-sm text-red-700">{erreurs.email}</span>}
        </div>
        <button onClick={() => mutate()} disabled={invalide || isPending || !online} className="w-full h-14 rounded-full bg-primary-700 text-white text-[17px] font-bold disabled:opacity-50">
          {isPending ? 'Enregistrement…' : 'Enregistrer'}
        </button>
      </div>
    </Modal>
  )
}

function NumeroSheet({ onClose, online }: { onClose: () => void; online: boolean }) {
  const [etape, setEtape] = useState<1 | 2>(1)
  const [numero, setNumero] = useState('')
  const [code, setCode] = useState('')
  const [chargement, setChargement] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  // OTP_RATE_LIMITED (SE07) : nouvel envoi impossible jusqu'à cette date
  const [envoiJusqua, setEnvoiJusqua] = useState<number | null>(null)
  const attenteEnvoi = useCompteARebours(envoiJusqua)
  const local = toLocalPhone(numero)
  const e164 = `+221${local}`
  // FR41 : erreur reliée au champ de l'étape affichée
  const idErreur = useId()
  const aideErreur = erreur ? { 'aria-invalid': true as const, 'aria-describedby': idErreur } : {}

  const envoyer = async () => {
    if (local.length !== 9) { setErreur('Numéro à 9 chiffres'); return }
    setChargement(true); setErreur(null)
    try {
      await userService.requestPhoneChange({ newPhone: e164 })
      setEtape(2)
    } catch (err) {
      const e = erreurOtp(err, "Impossible d'envoyer le code.")
      if (e.attente) setEnvoiJusqua(finAttente(e.attente))
      setErreur(e.texte)
    } finally { setChargement(false) }
  }
  const verifier = async () => {
    if (!/^\d{6}$/.test(code)) { setErreur('Code à 6 chiffres'); return }
    setChargement(true); setErreur(null)
    try {
      await userService.verifyPhoneChange({ newPhone: e164, code })
      toast.success('Numéro modifié — reconnectez-vous avec le nouveau numéro')
      clearAll()
      setTimeout(() => { window.location.href = '/login' }, 1200)
    } catch (err) {
      // OTP_TOO_MANY_ATTEMPTS : ce code ne marche plus, il faut en redemander un
      const e = erreurOtp(err)
      setErreur(e.nouveauCode ? e.texte : 'Code incorrect ou expiré.')
      if (e.nouveauCode) { setEtape(1); setCode('') }
      setChargement(false)
    }
  }

  return (
    <Modal isOpen onClose={onClose} title="Changer de numéro" size="sm">
      {etape === 1 ? (
        <div className="space-y-3">
          <p className="text-sm text-neutral-600">Un code sera envoyé par SMS sur le nouveau numéro.</p>
          <div className="flex gap-2">
            <span className="h-12 px-3 rounded-2xl bg-neutral-100 flex items-center font-semibold">+221</span>
            <input value={numero} onChange={(e) => setNumero(e.target.value.replace(/[^\d ]/g, ''))} inputMode="tel" autoComplete="tel" placeholder="77 123 45 67" aria-label="Nouveau numéro de téléphone" {...aideErreur} className="flex-1 h-12 px-4 rounded-2xl bg-neutral-100 text-[16px] outline-none focus:ring-2 focus:ring-primary-600" />
          </div>
          {erreur && <p id={idErreur} role="alert" className="text-sm text-red-700">{erreur}</p>}
          <button onClick={envoyer} disabled={chargement || !online || attenteEnvoi > 0} className="w-full h-14 rounded-full bg-primary-700 text-white text-[17px] font-bold disabled:opacity-50">
            {chargement ? 'Envoi…' : attenteEnvoi > 0 ? `Nouveau code dans ${compteARebours(attenteEnvoi)}` : 'Recevoir le code'}
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-neutral-600">Code envoyé au <b>{formatPhoneLocal(local)}</b>. Vous devrez ensuite vous reconnecter.</p>
          <input value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder="123456" autoFocus className={clsx(champ, 'text-center tracking-[0.4em] text-xl')} aria-label="Code reçu par SMS" {...aideErreur} />
          {erreur && <p id={idErreur} role="alert" className="text-sm text-red-700">{erreur}</p>}
          <button onClick={verifier} disabled={chargement || code.length !== 6} className="w-full h-14 rounded-full bg-primary-700 text-white text-[17px] font-bold disabled:opacity-50">
            {chargement ? 'Vérification…' : 'Confirmer'}
          </button>
          <button onClick={() => { setEtape(1); setCode('') }} className="w-full h-11 text-sm font-semibold text-neutral-600">Modifier le numéro</button>
        </div>
      )}
    </Modal>
  )
}

function MotDePasseSheet({ onClose, online }: { onClose: () => void; online: boolean }) {
  const [ancien, setAncien] = useState('')
  const [nouveau, setNouveau] = useState('')
  const [autres, setAutres] = useState(true)
  const [voir, setVoir] = useState(false)
  const [chargement, setChargement] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  // FR41 : champ auquel l'erreur se rapporte (null : refus du serveur, annoncé sans champ désigné)
  const [erreurSur, setErreurSur] = useState<'ancien' | 'nouveau' | null>(null)
  const idErreur = useId()
  const aideErreur = (c: 'ancien' | 'nouveau') => erreur && erreurSur === c
    ? { 'aria-invalid': true as const, 'aria-describedby': idErreur }
    : {}

  const valider = async () => {
    if (!ancien) { setErreur('Indiquez votre mot de passe actuel.'); setErreurSur('ancien'); return }
    if (nouveau.length < 8) { setErreur('Au moins 8 caractères.'); setErreurSur('nouveau'); return }
    setChargement(true); setErreur(null); setErreurSur(null)
    try {
      await securiteService.changerMotDePasse(ancien, nouveau, autres)
      toast.success(autres ? 'Mot de passe modifié · autres appareils déconnectés' : 'Mot de passe modifié')
      onClose()
    } catch (err) {
      setErreur(messageErreur(err, "Le mot de passe n'a pas pu être modifié."))
    } finally { setChargement(false) }
  }

  return (
    <Modal isOpen onClose={onClose} title="Modifier mon mot de passe" size="sm">
      <div className="space-y-3">
        <input value={ancien} onChange={(e) => setAncien(e.target.value)} type={voir ? 'text' : 'password'} autoComplete="current-password" placeholder="Mot de passe actuel" className={champ} aria-label="Mot de passe actuel" {...aideErreur('ancien')} />
        <input value={nouveau} onChange={(e) => setNouveau(e.target.value)} type={voir ? 'text' : 'password'} autoComplete="new-password" placeholder="Nouveau mot de passe (8 caractères min.)" className={champ} aria-label="Nouveau mot de passe" {...aideErreur('nouveau')} />
        <label className="flex items-center gap-2 text-sm text-neutral-700">
          <input type="checkbox" checked={voir} onChange={(e) => setVoir(e.target.checked)} className="w-5 h-5 accent-primary-700" /> Afficher
        </label>
        <label className="flex items-start gap-2 text-sm text-neutral-700">
          <input type="checkbox" checked={autres} onChange={(e) => setAutres(e.target.checked)} className="mt-0.5 w-5 h-5 accent-primary-700" />
          Déconnecter mes autres appareils
        </label>
        {erreur && <p id={idErreur} role="alert" className="text-sm text-red-700">{erreur}</p>}
        <button onClick={valider} disabled={chargement || !online} className="w-full h-14 rounded-full bg-primary-700 text-white text-[17px] font-bold disabled:opacity-50">
          {chargement ? 'Enregistrement…' : 'Enregistrer'}
        </button>
      </div>
    </Modal>
  )
}

/**
 * Appareils connectés (B20, B53) : « Cet appareil » repéré par `appareilId` (ou `courante`), badge
 * « Appareil de confiance », dernière utilisation. Déconnecter un autre appareil y coupe le code secret.
 */
function SessionsSheet({ onClose, online }: { onClose: () => void; online: boolean }) {
  const qc = useQueryClient()
  const monAppareil = getAppareilId()
  const [aRevoquer, setARevoquer] = useState<SessionAppareil | null>(null)
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['me', 'sessions'], queryFn: () => securiteService.listSessions() })
  const estCetAppareil = (s: SessionAppareil) => s.courante || (!!s.appareilId && s.appareilId === monAppareil)
  const { mutate: revoquer, isPending } = useMutation({
    mutationFn: (id: string) => securiteService.revoquerSession(id),
    onSuccess: (_, id) => {
      const session = data?.find((s) => s.id === id)
      if (session && estCetAppareil(session)) {
        // Révoquer cet appareil = se déconnecter : on vide l'état local (l'appareilId est gardé)
        clearAll()
        window.location.href = '/login'
        return
      }
      setARevoquer(null)
      qc.invalidateQueries({ queryKey: ['me', 'sessions'] })
      toast.success('Appareil déconnecté')
    },
    onError: (err) => toast.error(messageErreur(err, 'La déconnexion a échoué.')),
  })
  const nomAppareil = (s: SessionAppareil) => s.deviceInfo || (s.clientType === 'MOBILE' ? 'Application' : 'Navigateur')
  const derniere = (s: SessionAppareil) => s.derniereUtilisation ?? s.derniereActivite

  return (
    <Modal isOpen onClose={onClose} title="Appareils connectés" size="sm">
      <p className="text-sm text-neutral-600">Sur un appareil de confiance, votre code secret suffit pour vous connecter, sans mot de passe.</p>
      {isLoading ? (
        <div className="mt-3 space-y-2" aria-busy="true">{[0, 1].map((i) => <div key={i} className="h-16 rounded-2xl bg-neutral-100 animate-pulse" />)}</div>
      ) : isError ? (
        <button onClick={() => refetch()} className="mt-3 h-11 px-4 rounded-full bg-neutral-100 text-sm font-semibold">Réessayer</button>
      ) : (
        <ul className="mt-3 space-y-2">
          {(data ?? []).map((s) => {
            const ici = estCetAppareil(s)
            return (
              <li key={s.id} className={clsx('flex items-center gap-3 rounded-2xl border px-3 py-3', ici ? 'border-primary-200 bg-primary-50/40' : 'border-neutral-200')}>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-neutral-900 truncate">{nomAppareil(s)}</span>
                  <span className="mt-0.5 flex flex-wrap gap-1">
                    {ici && <span className="rounded-full bg-primary-100 px-2 py-0.5 text-[11px] font-semibold text-primary-800">Cet appareil</span>}
                    {s.confiance && <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-800">Appareil de confiance</span>}
                  </span>
                  <span className="block text-xs text-neutral-500">
                    {s.expiree ? 'Session expirée' : derniere(s) ? `Utilisé le ${formatDateHeure(derniere(s))}` : ''}
                  </span>
                </span>
                <button
                  onClick={() => (ici ? revoquer(s.id) : setARevoquer(s))}
                  disabled={!online || isPending}
                  className="h-9 px-3 rounded-full text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                >
                  {ici ? 'Me déconnecter' : 'Déconnecter'}
                </button>
              </li>
            )
          })}
          {(data ?? []).length === 0 && <li className="text-sm text-neutral-500">Aucune session active.</li>}
        </ul>
      )}

      <Modal isOpen={!!aRevoquer} onClose={() => setARevoquer(null)} title="Déconnecter cet appareil ?" size="sm">
        {aRevoquer && (
          <>
            <p className="text-neutral-600">
              « {nomAppareil(aRevoquer)} » sera déconnecté{aRevoquer.confiance ? ' et ne sera plus un appareil de confiance' : ''} :
              le code secret n’y fonctionnera plus, il faudra se reconnecter avec le mot de passe.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button onClick={() => setARevoquer(null)} className="h-12 rounded-full bg-neutral-100 font-semibold">Annuler</button>
              <button onClick={() => revoquer(aRevoquer.id)} disabled={isPending || !online} className="h-12 rounded-full bg-red-600 text-white font-bold disabled:opacity-50">
                {isPending ? '…' : 'Déconnecter'}
              </button>
            </div>
          </>
        )}
      </Modal>
    </Modal>
  )
}

// ─── Mise en page ────────────────────────────────────────────────────────────

function Section({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="px-1 mb-2 text-sm font-semibold text-neutral-500">{titre}</h2>
      <div className="bg-white rounded-3xl shadow-sm divide-y divide-neutral-100 overflow-hidden">{children}</div>
    </section>
  )
}

function Ligne({ icon, label, valeur, onClick, danger }: { icon: JSX.Element; label: string; valeur?: string; onClick: () => void; danger?: boolean }) {
  return (
    <button onClick={onClick} className="w-full flex items-center gap-3 px-4 min-h-[56px] text-left hover:bg-neutral-50">
      <span className={danger ? 'text-red-600' : 'text-neutral-600'}>{icon}</span>
      <span className={clsx('flex-1 text-[15px]', danger ? 'text-red-700 font-medium' : 'text-neutral-800')}>{label}</span>
      {valeur && <span className="text-sm text-neutral-500">{valeur}</span>}
      {!danger && <ChevronRight size={18} className="text-neutral-300" />}
    </button>
  )
}
