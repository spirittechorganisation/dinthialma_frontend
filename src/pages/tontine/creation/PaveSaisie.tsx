/**
 * FR38 — Pavé numérique compact pour une valeur saisie en texte (commission) :
 * pourcentage avec virgule (« 2,5 »), ou montant en francs avec la touche « 000 ». Touches de 52 px.
 */
import { Delete } from 'lucide-react'

export function PaveSaisie({ value, onChange, decimal }: { value: string; onChange: (v: string) => void; decimal: boolean }) {
  const touches = ['1', '2', '3', '4', '5', '6', '7', '8', '9', decimal ? ',' : '000', '0', 'del']
  const appuyer = (k: string) => {
    if (k === 'del') { onChange(value.slice(0, -1)); return }
    if (k === ',' && (value.includes(',') || value.includes('.') || !value)) return
    const suivant = `${value}${k}`
    // Au plus 9 chiffres, et 2 décimales pour un pourcentage
    if (suivant.replace(/\D/g, '').length > 9) return
    if (decimal && /[,.]\d{3,}$/.test(suivant)) return
    onChange(suivant)
  }
  return (
    <div className="grid grid-cols-3 gap-2" aria-label="Pavé numérique">
      {touches.map((k) => (
        <button
          key={k}
          type="button"
          onClick={() => appuyer(k)}
          aria-label={k === 'del' ? 'Effacer' : k}
          className="h-[52px] rounded-2xl bg-neutral-100 text-[22px] font-semibold text-neutral-900 active:bg-neutral-200 active:scale-[0.97] transition flex items-center justify-center"
        >
          {k === 'del' ? <Delete size={22} /> : k}
        </button>
      ))}
    </div>
  )
}
