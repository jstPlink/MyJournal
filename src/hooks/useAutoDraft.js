import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { newDraftId, removeDraft, saveDraft } from '../lib/drafts'
import { plainText } from '../lib/notes'
import { toast } from '../lib/toast'
import { createDraftNote } from '../lib/notes'
import { dayMonthLabel } from '../lib/dates'

// Salva da sola, mentre si scrive, la bozza di una NUOVA nota (vedi
// src/lib/drafts.js). `enabled` = la nota non esiste ancora sul server.
// Salva con un piccolo ritardo mentre si digita e, soprattutto, all'uscita
// dalla pagina (tasto Indietro, cambio scheda, chiusura): è proprio il caso
// "tornato indietro per sbaglio" a cui serve. `discard()` la toglie, da
// chiamare quando la nota è stata salvata (o messa in coda offline).
export function useAutoDraft({ enabled, draftId, form, peopleIds, tagIds, imageCount, extra }) {
  const [id] = useState(() => draftId || newDraftId())
  const discardedRef = useRef(false)
  const latestRef = useRef(null) // l'ultimo contenuto da salvare, o null se non c'è nulla
  const aliveRef = useRef(false) // falso solo dopo un'uscita vera (non il doppio montaggio di sviluppo)

  const { title, content, mood, timeStart, timeEnd, dateKey, place, songs } = form
  const meaningful = Boolean(
    title.trim() ||
      plainText(content).trim() ||
      songs?.length ||
      place ||
      peopleIds.length ||
      tagIds.length ||
      imageCount,
  )

  const payload = useMemo(
    () => ({
      id,
      dateKey,
      title,
      content,
      mood,
      timeStart,
      timeEnd,
      place: place || null,
      songs: songs || [],
      peopleIds,
      tagIds,
      imageCount: imageCount || 0,
      ...extra,
    }),
    [extra, id, dateKey, title, content, mood, timeStart, timeEnd, place, songs, peopleIds, tagIds, imageCount],
  )

  useEffect(() => {
    latestRef.current = enabled && meaningful ? payload : null
  }, [enabled, meaningful, payload])

  const flush = useCallback(() => {
    if (latestRef.current && !discardedRef.current) saveDraft(latestRef.current)
  }, [])

  // salvataggio ritardato mentre si scrive
  useEffect(() => {
    if (!enabled || discardedRef.current) return
    if (!meaningful) {
      removeDraft(id) // svuotata di proposito: niente bozza vuota
      return
    }
    const t = setTimeout(flush, 600)
    return () => clearTimeout(t)
  }, [enabled, meaningful, payload, id, flush])

  // all'uscita dalla pagina o quando l'app passa in secondo piano
  useEffect(() => {
    aliveRef.current = true
    const onHide = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', flush)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', flush)
      // uscita dalla pagina con una nota non salvata: resta come bozza e lo si dice
      if (latestRef.current && !discardedRef.current) {
        flush()
        const d = latestRef.current
        aliveRef.current = false
        // Bozza nel database: post-it nel giorno della nota, cercabile con il filtro «Bozze».
        // Se non riesce (offline, server non aggiornato) resta quella sul dispositivo.
        setTimeout(() => {
          if (aliveRef.current) return // si è solo rimontata la pagina
        createDraftNote(
          {
            dateKey: d.dateKey,
            title: d.title,
            content: d.content,
            mood: d.mood,
            timeStart: d.timeStart,
            timeEnd: d.timeEnd,
            place: d.place,
            songs: d.songs,
          },
          { peopleIds: d.peopleIds, tagIds: d.tagIds },
        )
          .then(() => {
            removeDraft(d.id)
            toast(`Nota salvata come bozza: la trovi come post-it nel giorno ${dayMonthLabel(d.dateKey)}.`)
          })
          .catch(() => {
            toast("Nota salvata come bozza: la trovi nell'etichetta a destra dello schermo.")
          })
        }, 80)
      }
    }
  }, [flush])

  const discard = useCallback(() => {
    discardedRef.current = true
    removeDraft(id)
  }, [id])

  return { discard }
}
