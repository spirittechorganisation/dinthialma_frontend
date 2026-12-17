import { forwardRef, SelectHTMLAttributes, useId } from 'react'
import { clsx } from 'clsx'
import { ChevronDown } from 'lucide-react'

interface Option {
  value: string | number
  label: string
}

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string
  error?: string
  options: Option[]
  placeholder?: string
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, error, options, placeholder, className, id, 'aria-describedby': decritPar, ...props }, ref) => {
    // FR41 : libellé et message d'erreur reliés à la liste, pour les lecteurs d'écran (TalkBack, VoiceOver)
    const idAuto = useId()
    const idChamp = id ?? idAuto
    const idErreur = `${idChamp}-erreur`
    const description = [decritPar, error ? idErreur : undefined].filter(Boolean).join(' ') || undefined
    return (
      <div className="w-full">
        {label && <label htmlFor={idChamp} className="block text-sm font-medium text-neutral-700 mb-1.5">{label}</label>}
        <div className="relative">
          <select
            ref={ref}
            id={idChamp}
            aria-invalid={error ? true : undefined}
            aria-describedby={description}
            className={clsx(
              'w-full h-12 pl-4 pr-10 rounded-xl border border-neutral-200 bg-white text-[15px] focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent appearance-none disabled:bg-neutral-100 disabled:cursor-not-allowed',
              error && 'border-error focus:ring-error',
              className
            )}
            {...props}
          >
            {placeholder && <option value="">{placeholder}</option>}
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 size-4 text-neutral-500 pointer-events-none" />
        </div>
        {error && <p id={idErreur} role="alert" className="mt-1 text-sm text-error">{error}</p>}
      </div>
    )
  }
)

Select.displayName = 'Select'
