/// <reference path="../pb_data/types.d.ts" />

// Opzioni delle note scelte dall'utente (persone, tag, canzoni, luogo,
// immagini): oggetto JSON { people, tags, songs, place, images } di booleani
// (vedi src/lib/noteOptions.js). Salvato sull'utente come moodGradient, così la
// scelta segue l'account su tutti i dispositivi. Vuoto/assente = predefiniti
// (luogo spento, il resto acceso).
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('users')
    users.fields.add(new Field({ type: 'json', name: 'noteOptions', maxSize: 2000 }))
    return app.save(users)
  },
  (app) => {
    const users = app.findCollectionByNameOrId('users')
    users.fields.removeByName('noteOptions')
    return app.save(users)
  },
)
