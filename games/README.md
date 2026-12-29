# Ajouter un jeu

1. Créer `games/<id>/` avec les trois fichiers ci-dessous.
2. Ajouter une ligne dans `games/index.js`.
3. Lancer `npm test` : `tests/contract.test.js` vérifie tout seul le nouveau jeu
   (il se termine même si personne ne joue, son état est transmissible, il ignore les messages absurdes).

Rien à toucher dans `core/` : équipe, connexion, minuteries, trophées, reprise et changement de jeu sont communs.

## `referee.js` : les règles, sur le téléphone de l'hôte

Fonctions pures : elles renvoient un nouvel état, sans écran, ni son, ni `Date.now()`.
`ctx` contient `{ rng, now }`. Un joueur est désigné par son rang (`pid`) dans `names`.

| Fonction | Rôle |
|---|---|
| `create(names, ctx)` | état de départ (objet JSON) |
| `receive(state, pid, m, ctx)` | message d'un joueur → une réponse, ou `null` s'il est à ignorer |
| `wait(state, ctx)` | `{ ms }` avant `timeout` ; avec `{ who, awayMs }`, délai plus court si ce joueur est déconnecté |
| `timeout(state, ctx)` | le délai est écoulé → une réponse. Obligatoire : c'est ce qui évite les parties bloquées |
| `winners(state)` | `null` tant que ça joue, sinon les `pid` gagnants (un trophée chacun) |
| `view(state, pid, ctx)` | facultatif : ce que ce joueur a le droit de voir (`pid` vaut `null` pour un spectateur) |
| `remember(state, past)` | facultatif : ce que le jeu retient d'une partie à l'autre (objet JSON), gardé sur le téléphone de l'hôte et rendu à `create` dans `ctx.past` (`null` la première fois) |
| `revive(state, ctx)` | facultatif : si l'état contient une heure, la recalculer après une mise en veille de l'hôte ; tous les écrans reçoivent alors `update` avec `ev` à `null` |

Une réponse est soit une **étape**, `{ state, ev }`, envoyée à tous avec l'événement à raconter, soit une
**mise à jour discrète**, `{ state, tell, except, keepTimer }` : `tell` est un petit message pour tous sauf `except`.

## `view.js` : l'écran de chaque joueur

`mount({ root, send, finish })` renvoie :

| Fonction | Rôle |
|---|---|
| `update({ state, me, ev, turn })` | nouvelle étape ; `ev` vaut `null` après une reconnexion, `me` vaut `null` pour un spectateur |
| `tell(m)` | mise à jour discrète |
| `stop()` | tout couper : sons, minuteries, animations |
| `hide()`, `destroy()` | facultatifs : téléphone mis en veille, jeu quitté |

`mountTv({ root, send, finish })`, facultatif, renvoie les mêmes fonctions pour une vue d'ensemble sur téléviseur
(`me` y vaut toujours `null`). Sans elle, la télé montre l'écran d'un spectateur.

`send(m)` parle à l'arbitre, `finish({ title, detail, content })` affiche la fin commune.
Outils : `core/ui.js` (voile, prénoms, `createTimeline`) et `core/audio.js` (`Sound.add` pour ses propres sons).

## `style.css`

Préfixer chaque règle par `.game-<id>`.
