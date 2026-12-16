import { motion } from 'motion/react'
import { useId } from 'react'
import { LANGS, setLang, useLang } from '../lib/i18n'
import { cn } from '../lib/cn'

/** EN / RU / KZ switch. The choice is kept in the browser. */
export default function LangSwitch({ className }: { className?: string }) {
  const lang = useLang()
  const id = useId()
  return (
    <div translate="no" className={cn('inline-flex rounded-lg border border-zinc-200 bg-white p-0.5 text-[11px]', className)}>
      {LANGS.map((l) => (
        <button
          key={l.value}
          title={l.name}
          onClick={() => setLang(l.value)}
          className={cn('relative rounded-md px-2 py-1 font-semibold transition-colors', lang === l.value ? 'text-white' : 'text-zinc-500 hover:text-zinc-900')}
        >
          {lang === l.value && (
            <motion.span layoutId={`lang-${id}`} className="absolute inset-0 rounded-md bg-zinc-900" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />
          )}
          <span className="relative">{l.label}</span>
        </button>
      ))}
    </div>
  )
}
