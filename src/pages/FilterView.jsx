import { useEffect, useMemo, useRef, useState } from 'react'
import DateStub from '../components/DateStub'
import { useNavigate } from 'react-router-dom'
import { useGoBack } from '../hooks/useBack'
import PhoneShell from '../components/PhoneShell'
import MobileTopBar from '../components/MobileTopBar'
import MobileBottomBar from '../components/MobileBottomBar'
import Footer from '../components/Footer'
import Icon from '../components/Icon'
import PersonAvatar from '../components/PersonAvatar'
import { useAuth } from '../context/AuthContext'
import {
  listNotesFiltered,
  describeError,
  peopleUsageCounts,
  songsUsageList,
  plainText,
  displayTitle,
} from '../lib/notes'
import { listPeople, topByUsage } from '../lib/people'
import { listTags } from '../lib/tags'
import { listPlaces } from '../lib/places'
import { useNoteOptions } from '../lib/noteOptions'
import { moodColor, moodTextColor } from '../lib/mood'
import { dateRangeBounds, dayKey, dayMonthLabel, todayKey } from '../lib/dates'
import { haptic, hapticTick } from '../lib/haptics'
import { listDreamsFiltered, dreamTitle } from '../lib/dreams'

const SORTS = [
  { key: 'mood-desc', label: 'Mood più alto' },
  { key: 'mood-asc', label: 'Mood più basso' },
  { key: 'date-desc', label: 'Più recenti' },
  { key: 'date-asc', label: 'Meno recenti' },
]

function sortNotes(list, sort) {
  const arr = [...list]
  switch (sort) {
    case 'mood-asc':
      arr.sort((a, b) => Number(a.mood) - Number(b.mood))
      break
    case 'date-asc':
      arr.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
      break
    case 'date-desc':
      arr.sort((a, b) => (a.date > b.date ? -1 : a.date < b.date ? 1 : 0))
      break
    case 'mood-desc':
    default:
      arr.sort((a, b) => Number(b.mood) - Number(a.mood))
  }
  return arr
}

const PAGE = 50 // risultati mostrati alla volta

const PERIODS = [
  { key: 'all', label: 'Tutto il diario' },
  { key: 'month', label: 'Ultimo mese' },
  { key: '3months', label: 'Ultimi 3 mesi' },
  { key: 'year', label: 'Quest\u2019anno' },
  { key: 'lastyear', label: 'Anno scorso' },
  { key: 'custom', label: 'Da / a\u2026' },
]

const ymd = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

// da/a (AAAA-MM-GG, vuoti = senza limite) per un periodo predefinito
function periodBounds(key) {
  const now = new Date()
  const y = now.getFullYear()
  switch (key) {
    case 'month':
      return { from: ymd(new Date(y, now.getMonth() - 1, now.getDate())), to: '' }
    case '3months':
      return { from: ymd(new Date(y, now.getMonth() - 3, now.getDate())), to: '' }
    case 'year':
      return { from: `${y}-01-01`, to: '' }
    case 'lastyear':
      return { from: `${y - 1}-01-01`, to: `${y - 1}-12-31` }
    default:
      return null
  }
}

const KINDS = [
  { key: 'notes', label: 'Note' },
  { key: 'drafts', label: 'Bozze' },
  { key: 'dreams', label: 'Sogni' },
  { key: 'all', label: 'Tutto' },
]

const inputCls = 'wf-input'

function ChipButton({ active, onClick, icon, square, children }) {
  return (
    <button
      type="button"
      onClick={() => {
        hapticTick()
        onClick()
      }}
      className={'wf-chip' + (square ? ' sq' : '') + (active ? ' active' : '')}
    >
      {icon && <Icon name={icon} size={12} />}
      {children}
    </button>
  )
}

export default function FilterView() {
  const noteOpts = useNoteOptions()
  const navigate = useNavigate()
  const goBack = useGoBack()
  const { user } = useAuth()
  const immichUrl = user?.immichUrl?.trim()
  const immichApiKey = user?.immichApiKey?.trim()
  const [panelOpen, setPanelOpen] = useState(true) // pannello dei filtri aperto o ridotto al riepilogo
  const [openSec, setOpenSec] = useState('') // sezione a chip aperta: 'people' | 'tags' | 'places' | 'songs'
  const [period, setPeriod] = useState('all') // vedi PERIODS
  const [visible, setVisible] = useState(PAGE) // quanti risultati mostrare (a blocchi)
  const [peopleUsage, setPeopleUsage] = useState(null)
  const [showAllPeople, setShowAllPeople] = useState(false)
  const [filters, setFilters] = useState({
    from: '',
    to: '',
    moodMin: '',
    moodMax: '',
    sort: 'date-desc',
    text: '',
    place: '',
    song: '',
    personIds: [],
    tagIds: [],
    hasSongs: false,
    hasPlace: false,
  })
  const [kind, setKind] = useState('all') // cosa cercare: 'notes' | 'drafts' | 'dreams' | 'all'
  const [results, setResults] = useState(null) // null = filtri non ancora applicati
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [people, setPeople] = useState([])
  const [peopleError, setPeopleError] = useState('')
  const [tags, setTags] = useState([])
  const [tagsError, setTagsError] = useState('')
  const [places, setPlaces] = useState([])
  const [placesError, setPlacesError] = useState('')
  const [songs, setSongs] = useState([])
  const [songsError, setSongsError] = useState('')

  useEffect(() => {
    listPeople()
      .then(setPeople)
      .catch((err) => setPeopleError(describeError(err)))
    listTags()
      .then(setTags)
      .catch((err) => setTagsError(describeError(err)))
    if (noteOpts.place) {
      listPlaces()
        .then(setPlaces)
        .catch((err) => setPlacesError(describeError(err)))
    }
    songsUsageList()
      .then(setSongs)
      .catch((err) => setSongsError(describeError(err)))
    peopleUsageCounts()
      .then(setPeopleUsage)
      .catch(() => {})
  }, [])

  const set = (patch) => setFilters((f) => ({ ...f, ...patch }))

  function togglePerson(id) {
    set({
      personIds: filters.personIds.includes(id)
        ? filters.personIds.filter((x) => x !== id)
        : [...filters.personIds, id],
    })
  }

  function toggleTag(id) {
    set({
      tagIds: filters.tagIds.includes(id)
        ? filters.tagIds.filter((x) => x !== id)
        : [...filters.tagIds, id],
    })
  }

  // Un solo luogo alla volta (il filtro sottostante confronta per nome, non
  // per relazione multipla come persone/tag): un secondo tap lo toglie.
  function togglePlace(name) {
    set({ place: filters.place === name ? '' : name })
  }

  // Una sola canzone alla volta, come il luogo (non è una relazione, è un
  // titolo confrontato per uguaglianza — vedi listNotesFiltered).
  function toggleSong(title) {
    set({ song: filters.song === title ? '' : title })
  }

  // La ricerca parte da sola a ogni cambio di filtro (testo con una piccola attesa); l'ultima
  // richiesta vince. Le note sono già in memoria: si filtra in locale, senza rete.
  const reqRef = useRef(0)
  async function applyFilters() {
    const req = ++reqRef.current
    setLoading(true)
    setError('')
    try {
      const { start, end } = dateRangeBounds(filters.from, filters.to)
      const moodMin = filters.moodMin !== '' ? Math.min(100, Number(filters.moodMin)) / 100 : undefined
      const moodMax = filters.moodMax !== '' ? Math.min(100, Number(filters.moodMax)) / 100 : undefined
      const dreamList =
        kind === 'notes' || kind === 'drafts'
          ? []
          : (await listDreamsFiltered({ start, end, text: filters.text })).map((d) => ({ ...d, _dream: true }))
      const list = kind === 'dreams' ? [] : await listNotesFiltered({
        start,
        end,
        moodMin,
        moodMax,
        text: filters.text,
        place: filters.place,
        song: filters.song,
        personIds: filters.personIds,
        tagIds: filters.tagIds,
        hasSongs: filters.hasSongs,
        hasPlace: filters.hasPlace,
        drafts: kind === 'drafts' ? 'only' : 'exclude',
      })
      const sorted = [...sortNotes(list, filters.sort), ...dreamList]
      if (req !== reqRef.current) return
      setResults(sorted)
      setVisible(PAGE)
    } catch (err) {
      if (req !== reqRef.current) return
      setError(describeError(err))
      setResults([])
    } finally {
      if (req === reqRef.current) setLoading(false)
    }
  }

  const applyRef = useRef(applyFilters)
  applyRef.current = applyFilters
  const firstRun = useRef(true)
  useEffect(() => {
    const t = setTimeout(() => applyRef.current(), firstRun.current ? 0 : 350)
    firstRun.current = false
    return () => clearTimeout(t)
  }, [filters, kind])

  function pickPeriod(key) {
    setPeriod(key)
    const b = periodBounds(key)
    if (b) set(b)
    else if (key === 'all') set({ from: '', to: '' })
  }

  const personNames = people.filter((p) => filters.personIds.includes(p.id)).map((p) => p.name)
  const tagNames = tags.filter((x) => filters.tagIds.includes(x.id)).map((x) => x.name)
  const moodActive = filters.moodMin !== '' || filters.moodMax !== ''
  const periodLabel = PERIODS.find((x) => x.key === period)?.label
  const summary = [
    KINDS.find((k) => k.key === kind)?.label,
    period !== 'all' && periodLabel,
    ...personNames.slice(0, 2),
    personNames.length > 2 && `+${personNames.length - 2}`,
    ...tagNames.slice(0, 1).map((x) => `#${x}`),
    filters.place,
    filters.song,
    filters.hasSongs && 'con canzoni',
    filters.hasPlace && 'con luoghi',
    moodActive && `mood ${filters.moodMin || 0}\u2013${filters.moodMax || 100}`,
  ]
    .filter(Boolean)
    .join(' \u00b7 ')

  const shown = useMemo(() => (results ? results.slice(0, visible) : null), [results, visible])

  return (
    <PhoneShell>
      <MobileTopBar className="mtop-day">
        <button
          type="button"
          className="mchev"
          onClick={() => {
            haptic()
            goBack()
          }}
          title="Indietro"
          aria-label="Indietro"
        >
          <Icon name="chevron-left" size={21} strokeWidth={2.8} />
        </button>
        <h2 className="flex-1 text-center font-serif text-xl font-extrabold text-ink">
          Filtri
        </h2>
        <span className="w-[34px]" />
      </MobileTopBar>

      <main className="anim-page flex-1 overflow-y-auto no-scrollbar px-3 py-4">
        <div className="fv-panel">
        <div className="fv-q">
          <Icon name="search" size={16} />
          <input
            type="text"
            placeholder="Cerca nel testo…"
            aria-label="Cerca nel testo"
            value={filters.text}
            onChange={(e) => set({ text: e.target.value })}
          />
          {filters.text && (
            <button type="button" aria-label="Svuota" onClick={() => { hapticTick(); set({ text: '' }) }} className="fv-x">
              <Icon name="x" size={14} />
            </button>
          )}
          <button
            type="button"
            className={'fv-toggle' + (panelOpen ? ' on' : '')}
            onClick={() => { hapticTick(); setPanelOpen((v) => !v) }}
            aria-label={panelOpen ? 'Comprimi i filtri' : 'Mostra i filtri'}
            aria-expanded={panelOpen}
            title={panelOpen ? 'Comprimi i filtri' : 'Mostra i filtri'}
          >
            <Icon name="sliders" size={17} />
          </button>
        </div>

          <button type="button" className="fv-sum" onClick={() => { hapticTick(); setPanelOpen((v) => !v) }} aria-expanded={panelOpen}>
            <span className="fv-sum-t">{summary || 'Nessun filtro'}</span>
            <Icon name="chevron-down" size={16} className={'shrink-0 transition-transform ' + (panelOpen ? 'rotate-180' : '')} />
          </button>

          {panelOpen && (
            <div className="fv-body">
              <div className="fv-grid">
                <label className="fv-sel">
                  <small>Cosa</small>
                  <select value={kind} onChange={(e) => { hapticTick(); setKind(e.target.value) }}>
                    {KINDS.map((k) => (
                      <option key={k.key} value={k.key}>{k.label}</option>
                    ))}
                  </select>
                </label>
                <label className="fv-sel">
                  <small>Periodo</small>
                  <select value={period} onChange={(e) => { hapticTick(); pickPeriod(e.target.value) }}>
                    {PERIODS.map((k) => (
                      <option key={k.key} value={k.key}>{k.label}</option>
                    ))}
                  </select>
                </label>
                <label className="fv-sel">
                  <small>Ordine</small>
                  <select value={filters.sort} onChange={(e) => { hapticTick(); set({ sort: e.target.value }) }}>
                    {SORTS.map((s) => (
                      <option key={s.key} value={s.key}>{s.label}</option>
                    ))}
                  </select>
                </label>
                <button type="button" className="fv-sel fv-btn" onClick={() => { hapticTick(); setOpenSec(openSec === 'people' ? '' : 'people') }}>
                  <small>Persone</small>
                  <span>{personNames.length ? personNames.slice(0, 2).join(', ') + (personNames.length > 2 ? ` +${personNames.length - 2}` : '') : 'Qualsiasi'}</span>
                </button>
                <button type="button" className="fv-sel fv-btn" onClick={() => { hapticTick(); setOpenSec(openSec === 'tags' ? '' : 'tags') }}>
                  <small>Tag</small>
                  <span>{tagNames.length ? tagNames.slice(0, 2).join(', ') + (tagNames.length > 2 ? ` +${tagNames.length - 2}` : '') : 'Qualsiasi'}</span>
                </button>
                {noteOpts.place ? (
                  <button type="button" className="fv-sel fv-btn" onClick={() => { hapticTick(); setOpenSec(openSec === 'places' ? '' : 'places') }}>
                    <small>Luogo</small>
                    <span>{filters.place || (filters.hasPlace ? 'Con luogo' : 'Qualsiasi')}</span>
                  </button>
                ) : null}
                <button type="button" className="fv-sel fv-btn" onClick={() => { hapticTick(); setOpenSec(openSec === 'songs' ? '' : 'songs') }}>
                  <small>Canzone</small>
                  <span>{filters.song || (filters.hasSongs ? 'Con canzone' : 'Qualsiasi')}</span>
                </button>
              </div>

              {(kind === 'dreams' || kind === 'all') && (
                <p className="fv-note">Per i sogni valgono solo periodo e testo.</p>
              )}

              {period === 'custom' && (
                <div className="wf-row mt-2">
                  <input type="date" aria-label="Da" value={filters.from} onChange={(e) => set({ from: e.target.value })} className={inputCls} />
                  <span className="wf-sep">–</span>
                  <input type="date" aria-label="A" value={filters.to} onChange={(e) => set({ to: e.target.value })} className={inputCls} />
                </div>
              )}

              <div className="fv-mood">
                <small>Mood</small>
                <input type="text" inputMode="numeric" placeholder="0" aria-label="Mood minimo" value={filters.moodMin} onChange={(e) => set({ moodMin: e.target.value.replace(/\D/g, '').slice(0, 3) })} className={inputCls} />
                <span className="wf-sep">–</span>
                <input type="text" inputMode="numeric" placeholder="100" aria-label="Mood massimo" value={filters.moodMax} onChange={(e) => set({ moodMax: e.target.value.replace(/\D/g, '').slice(0, 3) })} className={inputCls} />
              </div>

              {openSec === 'people' && (
                <div className="fv-chips">
                  {peopleError && <p className="text-xs text-delete-dark">{peopleError}</p>}
                  <div className="flex flex-wrap gap-1.5">
                    {(showAllPeople ? people : topByUsage(people, peopleUsage, filters.personIds, 10)).map((p) => {
                      const active = filters.personIds.includes(p.id)
                      return (
                        <button key={p.id} type="button" onClick={() => { hapticTick(); togglePerson(p.id) }} className={'wf-chip' + (active ? ' active' : '')}>
                          <PersonAvatar person={p} immichUrl={immichUrl} immichApiKey={immichApiKey} size={20} />
                          {p.name}
                        </button>
                      )
                    })}
                  </div>
                  {people.length > 10 && (
                    <button type="button" onClick={() => { hapticTick(); setShowAllPeople((v) => !v) }} className="wf-more">
                      {showAllPeople ? 'Mostra solo le più frequenti' : `Mostra tutte (${people.length})`}
                    </button>
                  )}
                </div>
              )}

              {openSec === 'tags' && (
                <div className="fv-chips">
                  {tagsError && <p className="text-xs text-delete-dark">{tagsError}</p>}
                  <div className="wf-chips">
                    {tags.map((x) => (
                      <ChipButton key={x.id} square icon="tag" active={filters.tagIds.includes(x.id)} onClick={() => toggleTag(x.id)}>
                        {x.name}
                      </ChipButton>
                    ))}
                  </div>
                </div>
              )}

              {openSec === 'places' && noteOpts.place && (
                <div className="fv-chips">
                  {placesError && <p className="text-xs text-delete-dark">{placesError}</p>}
                  <div className="wf-chips">
                    <ChipButton icon="map-pin" active={filters.hasPlace} onClick={() => set({ hasPlace: !filters.hasPlace })}>
                      Note con luoghi
                    </ChipButton>
                    {places.map((p) => (
                      <ChipButton key={p.id} icon="map-pin" active={filters.place === p.name} onClick={() => togglePlace(p.name)}>
                        {p.name}
                      </ChipButton>
                    ))}
                  </div>
                </div>
              )}

              {openSec === 'songs' && (
                <div className="fv-chips">
                  {songsError && <p className="text-xs text-delete-dark">{songsError}</p>}
                  <div className="wf-chips">
                    <ChipButton icon="music" active={filters.hasSongs} onClick={() => set({ hasSongs: !filters.hasSongs })}>
                      Note con canzoni
                    </ChipButton>
                    {songs.map((s) => (
                      <ChipButton key={s.title} icon="cassette" active={filters.song === s.title} onClick={() => toggleSong(s.title)}>
                        {s.title}
                      </ChipButton>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="mt-5">
          {error && (
            <p className="mb-3 rounded-2xl bg-delete/10 px-4 py-3 text-sm text-delete-dark">
              {error}
            </p>
          )}

          {results === null && !error && <p className="wf-empty">Cerco…</p>}

          {results !== null && (
            <>
              <p className="wf-results-head" aria-busy={loading}>
                {kind === 'notes' || kind === 'drafts'
                  ? `${results.length} ${results.length === 1 ? 'nota trovata' : 'note trovate'}`
                  : `${results.length} ${results.length === 1 ? 'risultato' : 'risultati'}`}
              </p>
              <div className="wf-results">
                <ul>
                  {shown.map((n, i) =>
                    n._dream ? (
                      <li key={'d' + n.id}>
                        <button type="button" onClick={() => navigate(`/dream/${n.id}`)} className="dream-result">
                          <span className="dr-t"><Icon name="moon" size={15} />{dreamTitle(n)}</span>
                          <span className="dr-d">{dayMonthLabel(dayKey(n.date))}</span>
                          {plainText(n.content) && <span className="dr-x">{plainText(n.content)}</span>}
                        </button>
                      </li>
                    ) : (
                    <li key={n.id}>
                      <button
                        type="button"
                        onClick={() => navigate(`/note/${n.id}`)}
                        style={{ '--i': i }}
                        className="anim-row wf-result tk-row"
                      >
                        <DateStub dateKey={dayKey(n.date)} />
                        <span className="tk-text">
                          <span className="tk-line">
                            {n.title ? displayTitle(n.title) : <span className="italic">Senza titolo</span>}
                          </span>
                        </span>
                        <span
                          className="wf-result-badge"
                          style={{
                            backgroundColor: moodColor(n.mood),
                            color: moodTextColor(n.mood),
                          }}
                        >
                          {Math.round(Number(n.mood) * 100)}
                        </span>
                      </button>
                    </li>
                  )
)}
                </ul>
              </div>
              {results.length > visible && (
                <button type="button" className="fv-more" onClick={() => { hapticTick(); setVisible((v) => v + PAGE) }}>
                  Mostra altre {Math.min(PAGE, results.length - visible)}
                </button>
              )}
            </>
          )}
        </div>
      </main>

      <MobileBottomBar>
        <Footer
          items={[
            { icon: 'settings', title: 'Opzioni', onClick: () => navigate('/profilo') },
            { icon: 'search', title: 'Filtri', active: true },
          ]}
          primaryIcon="plus"
          primaryTitle="Nuova nota (oggi)"
          onPrimary={() => navigate(`/note/new?date=${todayKey()}`)}
        />
      </MobileBottomBar>
    </PhoneShell>
  )
}
