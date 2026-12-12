/// <reference path="../pb_data/types.d.ts" />

// Bozza: una nota abbandonata prima di essere salvata resta nel database con `draft` vero.
// Compare come post-it nel giorno in cui era stata creata, si può cercare con il filtro
// «Bozze» e NON conta in statistiche, mood, riassunti e conteggi. Salvandola davvero
// (da pagina nota) `draft` torna falso.
migrate((app) => {
  const notes = app.findCollectionByNameOrId('note')

  notes.fields.add(new Field({ type: 'bool', name: 'draft' }))

  return app.save(notes)
}, (app) => {
  const notes = app.findCollectionByNameOrId('note')

  notes.fields.removeByName('draft')

  return app.save(notes)
})
