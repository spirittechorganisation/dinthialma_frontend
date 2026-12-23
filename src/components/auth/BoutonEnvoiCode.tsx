/**
 * Bouton d'envoi du code SMS (FR43) : pendant OTP_RATE_LIMITED, grisé avec « Nouveau code dans mm:ss »
 * (`data.retryAfterSeconds`), puis réactivé ; `onFin` permet alors d'effacer le message de la limite.
 * `jusqua` vaut null pour un autre numéro que celui limité. Les lecteurs d'écran entendent le début et la fin
 * de l'attente (aria-live poli), pas chaque seconde.
 */
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { useCompteARebours } from '@/hooks/useCompteARebours'
import { compteARebours, minutesSecondes } from '@/lib/securite'

export function BoutonEnvoiCode({ jusqua, loading, onFin, children }: {
  jusqua: number | null
  loading?: boolean
  /** Fin de l'attente (délai écoulé ou autre numéro) */
  onFin?: () => void
  children: string
}) {
  const reste = useCompteARebours(jusqua)
  const [annonce, setAnnonce] = useState('')
  const enAttente = useRef(false)
  const finRef = useRef(onFin)
  useEffect(() => { finRef.current = onFin })

  useEffect(() => {
    if (reste > 0 && !enAttente.current) {
      enAttente.current = true
      setAnnonce(`Nouveau code possible dans ${compteARebours(reste)}.`)
    } else if (reste === 0 && enAttente.current) {
      enAttente.current = false
      setAnnonce('Vous pouvez demander un nouveau code.')
      finRef.current?.()
    }
  }, [reste])

  return (
    <>
      <Button type="submit" className="w-full" size="lg" loading={loading} disabled={reste > 0}>
        {reste > 0 ? `Nouveau code dans ${minutesSecondes(reste)}` : children}
      </Button>
      <p className="sr-only" aria-live="polite">{annonce}</p>
    </>
  )
}
