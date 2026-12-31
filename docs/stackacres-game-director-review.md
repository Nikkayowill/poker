# StackAcres game director review, 30 December 2026

Written on the first pass, before the later commits to six branches. Judgements below are one reviewer's opinion unless a test or measurement is named. No person other than the builders has
played this, so nothing here says whether people come back. See the [integration review](stackacres-integration-review.md).

## Combined experience

The new work pulls in one direction: the game now says what to do next, says why something failed, and the town reacts
to the player. The weakest point is that several branches each add something that talks to the player (Ray's tag, signs,
day summary, story scenes, profession messages). Each is reasonable alone. Together a new player could be reading more
than farming, which only a watched playtest can settle.

One new farm was walked through in a browser shaped like a sideways phone (844×390): film, farmer creation, first view,
three crops, one night, harvest, first sale. Planting and harvesting were sent straight to the server, so this shows what
a new player sees, not how the controls feel. It ran without 1063, with no page errors.

- The first view is clear: one next step, a note that says where, and a road sign.
- A passing townsperson's speech bubble appears at the same moment as Ray's note. The first screen would be calmer if
  ambient chatter waited.

![The first view](screenshots/stackacres-integration/first-view.webp)
![After the first sale](screenshots/stackacres-integration/after-first-sale.webp)

Not walked as journeys: an established farm, animals, business ownership, exploring and decorating. They rest on the
browser and database tests, and no old save from a real player was used.

## By department

| Area | Improved | Still open | Evidence, confidence | Next |
|---|---|---|---|---|
| First-time play | Tag, signs, sleep from noon | Wheat wait of four nights; Map does not highlight Home | 1056's report and browser tests; medium | Watch five new players |
| Farming | Family trees, sire, fair, coats | New content during a freeze; barn still shows a life stage for rented animals | Unit and SQL tests; medium on rules, low on enjoyment | Decide scope, then stop adding |
| Animal attachment | Name tags, family tree, a dog that learns | Dog training is kept in the browser, not the save | Code review; low | Ask players whether they can name an animal a day later |
| People | Stories and remembered gifts | Openers treat old friends as strangers; nearly every arc is wound, confession, repair, thanks | Text read, not played; medium | Cut about a fifth, read aloud |
| Town restoration | Little new | What the player's money changes is not strongly shown | Code; low | Make one restored building visibly different |
| Professions | Failures and scores explained | Rifle, big game, night hunts and harbour fishing unplayed | Browser tests; medium | Play those four |
| Business ownership | Honest till and wage figures | "Real hour" wording is wrong for players who sleep | Code; high | Reword |
| Economy | Deterministic model and audit | Simulator leaves out sire, fair and silo | Model rerun on four headline numbers; medium | Keep prices still until playtests |
| Personalisation | House, yard and movable buildings (already merged) | Nothing new in this batch | Existing tests; medium | Leave as is |
| Art and atmosphere | Lit windows, mist, moths, rain | Rain sound never heard by anyone; moths may draw over roofs | Screenshots; medium | Listen, look on a phone |
| Mobile | Second thumb, stick assist, full screen | F1, F6; no physical phone | Emulated viewports; medium | Run the device checklist |
| Desktop | Wheel and keyboard zoom | Full screen untried on a real monitor or Safari | Chromium only; medium | One Safari pass |
| Performance | 1063: lighter Homestead and Far Field, much less picture memory, leak fixed | Nothing measured on a phone | Probe in a software renderer; medium | Measure a real phone |
| Reliability | Double purchase and blocked payouts fixed | Server store code untested against a real database | Tests; high for what is covered | Merge 1060 early |
| Cohesion | Shared direction | Too many voices at once; approvals are scattered | Judgement; low | One owner-facing list of exceptions |

## Creative questions

- **Memorable:** restoring Ray's farm while a town with names gets better for it.
- **Strongest differentiator:** the link between farm money and the shelter, grocery, gym and services. It is shown less
  than it deserves.
- **Reason to return:** crops and animals that change overnight, with people who remember.
- **Underdeveloped:** seeing the town change.
- **Where players get overwhelmed:** the first days, and any day the tag, a sign, a summary and a story all arrive.
- **Short of professional polish:** wording that differs from the rules, HUD space on the smallest phones, sound nobody
  has listened to.
- **Deserves refinement:** the opening, phone controls, story pacing.
- **Enough for now:** economy modelling, fishing and placement. More there returns little.

Recommendation: stop adding features, merge what is sound, and watch people play.

## A first playtest round

Use the methods already in `docs/stackacres-first-30-minutes.md` and `docs/stackacres-choice-test.md`. Five people who
have never seen the code, each on their own phone, one session, no help unless stuck for two minutes.

| Task | Starting point |
|---|---|
| Play until the first harvest and first sale | New farm |
| Then "do whatever you like" for ten minutes | Same session |
| One cast, one baked loaf, one café order, one town delivery | A prepared save |
| Move a piece of furniture or a building | A prepared save |
| Open yesterday's farm and say what to do | The next day, only if they come back by themselves |

For each, record: start state, device, deployed commit, task, first point of confusion, help given, finished or not,
whether they carried on unasked, what they said unprompted, and whether they returned.
