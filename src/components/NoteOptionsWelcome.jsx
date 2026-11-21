import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useAuth } from '../context/AuthContext'
import NoteOptionsControls from './NoteOptionsControls'
import { clearNoteOptionsPending, isNoteOptionsPending, saveNoteOptions, getNoteOptions } from '../lib/noteOptions'
import { haptic } from '../lib/haptics'

// Dopo aver creato un account: scelta di cosa si vuole poter aggiungere alle
// note (persone, tag, canzoni, luogo, immagini). Si può cambiare in ogni
// momento da Impostazioni → Opzioni delle note. Montato una volta sola, sopra
// le pagine protette (vedi RequireAuth).
export default function NoteOptionsWelcome() {
  const { user } = useAuth()
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (user?.id && isNoteOptionsPending(user.id)) setOpen(true)
  }, [user?.id])

  if (!open || !user?.id) return null

  function done() {
    haptic()
    // chi chiude senza toccare nulla tiene i predefiniti, ma resta scritto sull'account
    saveNoteOptions(getNoteOptions())
    clearNoteOptionsPending(user.id)
    setOpen(false)
  }

  return createPortal(
    <div className="ncs-backdrop" role="dialog" aria-modal="true" aria-label="Opzioni delle note">
      <div className="ncs-sheet gms-sheet" onClick={(e) => e.stopPropagation()}>
        <span className="ncs-tape a" aria-hidden="true" />
        <span className="ncs-tape b" aria-hidden="true" />
        <div className="ncs-head">
          <h3 className="ncs-title">Cosa vuoi aggiungere alle note?</h3>
        </div>
        <div className="gms-body">
          <p className="mb-3 text-sm text-ink-soft">
            Scegli le opzioni che vuoi vedere quando scrivi una nota. Puoi cambiarle quando vuoi da
            Impostazioni → Opzioni delle note, e valgono su tutti i tuoi dispositivi.
          </p>
          <NoteOptionsControls />
          <button type="button" onClick={done} className="gms-cta mt-4 w-full">
            Fatto
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
