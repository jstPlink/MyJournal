import Icon from './Icon'
import { NOTE_OPTIONS, saveNoteOptions, useNoteOptions } from '../lib/noteOptions'
import { haptic } from '../lib/haptics'

// Elenco di interruttori «cosa vuoi poter aggiungere alle note». Usato in
// Impostazioni → Opzioni delle note e nella schermata di scelta dopo la
// registrazione. La scelta si salva subito sull'account.
export default function NoteOptionsControls() {
  const options = useNoteOptions()
  return (
    <div className="space-y-2 text-xs sm:text-sm">
      {NOTE_OPTIONS.map((o) => (
        <label
          key={o.id}
          className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-tag px-4 py-2.5 font-bold text-ink"
        >
          <span className="flex min-w-0 items-center gap-3">
            <Icon name={o.icon} size={16} className="shrink-0" />
            <span className="min-w-0">
              <span className="block">{o.label}</span>
              <span className="block text-xs font-normal text-ink-soft">{o.hint}</span>
            </span>
          </span>
          <input
            type="checkbox"
            checked={options[o.id]}
            onChange={(e) => {
              haptic()
              saveNoteOptions({ ...options, [o.id]: e.target.checked })
            }}
            className="h-5 w-5 shrink-0 accent-[var(--color-ink)]"
            aria-label={'Aggiungi ' + o.label.toLowerCase() + ' alle note'}
          />
        </label>
      ))}
    </div>
  )
}
