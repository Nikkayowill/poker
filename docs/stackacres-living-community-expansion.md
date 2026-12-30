# A town that knows you: the plan, and what is built

30 December 2026. This began as a plan for approval. Kayo asked for each part in turn that day, and **every part now has something built**, marked "Built so far" in its section, with what is still open beside it. What changed for players is in [the audit](stackacres-npc-audit.md).

## The aim

You come back after a week. Ray has the kettle on. Elsie has nine things to tell you. The shelter's lamp is lit, and people sit under the roof you paid for. Nobody hands you a list.

Three rules for everything below:

1. **People before chores.** No daily task to stay friends. Nobody grows cold because you were away.
2. **Only what happened.** A line about your past reads it from the save. If the save can't prove it, nobody says it.
3. **Written, not generated.** Every line is authored and picked by rules. No AI service, no running cost.

## Recommended order

| Order | Part | Size | Database change | Waits on |
|---|---|---|---|---|
| 1 | [A. Character memory](#a-character-memory) | Medium | Yes | Nothing |
| 2 | [B. Personal storylines](#b-personal-storylines) | Large | Shares A's | A |
| 3 | [E. Community transformation](#e-community-transformation) | Medium | No | Art |
| 4 | [G. Farm visitors](#g-farm-visitors) | Medium | Small | A |
| 5 | [H. Business recognition](#h-business-recognition) | Small | No | Nothing |
| 6 | [D. Purposeful routines](#d-purposeful-routines) | Medium | No | Nothing |
| 7 | [C. Friendships between them](#c-friendships-between-them) | Medium | No | B |
| 8 | [I. Community history](#i-community-history) | Medium | Shares A's | A, E |
| 9 | [F. Seasonal celebrations](#f-seasonal-celebrations) | Large | Small | D |

The first two matter most. Everything else is better once people can remember.

## A. Character memory

**Built so far.** The first gift and the latest loved gift, kept on the friendship row and written in the same step as the gift. Thanks for each repair, read from the date the game already kept. Tenants who know their landlord. No new table and no extra read. The town also knows the farm's animals by name, its cat and dog, its catches and the farmer's skills (`lib/stackacres/talk/farm-known.ts`). Still to do: the date a business was bought, the day you became friends, and small talk remembered on the server. What follows is the full plan.

**What the player gets.** Someone mentions a thing you did together, weeks later.

**Example.** You gave Vince a meat pie the day the station opened. A fortnight on: "Still think about that pie. Best shift I ever worked."

**Already there.** Friendship rows, gift actions, repair stages, the Supply Board's records, the rules that pick a line, device memory of what was said.

**New.** A short list of moments per save: `first_gift`, `loved_gift`, `repair_paid`, `became_friends`, `business_bought`. The server writes one inside the action that caused it, so a moment can't be claimed by the browser. Lines gain a `remembers` condition.

**Persistence.** One table: save, person, kind, item, farm day. At most twelve moments per person, oldest ordinary ones dropped first. Heard lines and visit counts move from the device into the same row, sent with the next farm action rather than on their own.

**Performance.** One extra read when the farm loads. Nothing per frame.

**Old saves.** They start empty. People simply don't mention a past they can't prove. Friendship points still make them warm.

**Complexity.** Medium. The care is in retries: a repeated action must not write the moment twice.

## B. Personal storylines

**Built so far.** All eighteen who take gifts, four scenes each. A new one is a file in `lib/stackacres/talk/scenes` and a line in `lib/stackacres/story-chapters.ts`. All were written from or checked against Kayo's persona list. **They need playing and Kayo's ear.** Four change the person's day: Elsie, Jonah, Pablo and Mateo. Still to build from this section: the same for the other fourteen, and any keepsake. What follows is the full plan.

**What the player gets.** Four or five scenes per person that move their life forward, at friendship steps that already exist.

**Examples.**

- **Elsie** is good enough for the bakery and won't say so. She practises on you. In the last scene she is behind the counter, and stays there.
- **Ada** pretends not to live at the shelter. She lets you carry her box in. Later she shows a new arrival where the blankets are.
- **Pierre** cooks again, first as your Personal Chef at the farm kitchen, then as Head Chef once you own the restaurant. This is the arc in Kayo's persona list.
- **Jonah** won't look at the old family farm. In the end he helps Ray with the calves.
- **Vince** has never told anyone about the house he lost. He tells you while checking your stove.
- **Ray** teaches you the one job he has never let anyone else do.
- **Dev** has clear days and foggy ones. A scene where you learn to sit with him, the way Elsie does, and say nothing.
- **Ada** lets Kito and Rhea help, slowly, and stops pretending she isn't staying.

The arcs for all eighteen are in Kayo's persona list. Write each story from it.

**Already there.** Dialogue card, choices, friendship points, routines with versions, map markers.

**New.** A scene list per person with its conditions, and a chapter number in the save. A finished chapter can change where someone spends the day.

**Persistence.** Chapter reached per person, in A's row.

**Performance.** Checked when a talk opens.

**Old saves.** A player who already has the points gets the first scene next time, one scene a visit, never all at once.

**Complexity.** Large, nearly all of it writing. Build Elsie first and play her before writing the rest.

**For Kayo.** Is the scene the reward, or is there a keepsake too? Beara has four. The other seventeen have none.

## C. Friendships between them

**Built so far.** Ten written pairs in `lib/stackacres-td/town-pairs.ts`, four exchanges each, gone round a day at a time, plus lines that follow the stories. Not built: pairs drifting towards each other's bench.

**What the player gets.** A town that goes on without you. Pierre and Yusuf argue about pepper for a week, then cook together.

**Already there.** Paired chats, who has met whom today, lines that name each other, a favourite topic per pair.

**New.** About ten written pairs, each with a short run of chats that moves on by farm day and by B's chapters. Pairs drift towards each other's bench.

**Persistence.** None. The run is worked out from the farm day and the chapters, so every device sees the same one.

**Performance.** Same as today's chats.

**Old saves.** No change.

**Complexity.** Medium.

## D. Purposeful routines

**Built so far.** A step in someone's day can say what they carry there (`carry` in `lib/stackacres-td/npc-routine.ts`), and seven people do. Not built: two people arriving together on purpose.

**What the player gets.** People do things you can read from across the square. Felix carries Olive's loaves to the shelter. Vince checks doors at dusk.

**Already there.** Daily plans, weekly church and market days, rainy days, versions after repairs, chores with animations.

**New.** Carried items on a walk, and "with someone" stops that bring two people to one place at one time. Each new stop needs room for two and a check that it keeps doorways clear.

**Persistence.** None.

**Performance.** Plans are made once a day inside the current 3 ms budget. Keep that number. The crowd test must still pass.

**Old saves.** No change.

**Complexity.** Medium. The carrying art is the slow part.

## E. Community transformation

**What the player gets.** You can see what you paid for. Benches empty, windows lit, a bed for everyone.

**Example.** At the shelter's third stage there is a supper on market day. People sit together. Nobody makes a speech about you. Umar nods.

**Already there.** Four institutions with stages, routines that change with them, repair art, lines for each stage.

**New.** For each stage: one thing to see outside, one person whose day changes, one sound. Lines for the middle stages, which are the thinnest now.

**Persistence.** None. Stages are saved already.

**Performance.** A few more sprites on the town map. Measure on a phone.

**Old saves.** They see it at once.

**Complexity.** Medium.

**Care.** People in need keep their dignity. Nobody is a prop, begs, or thanks you on cue. Ada, Rhea and Umar set the tone.

## F. Seasonal celebrations

**Built so far.** Four gatherings, one a season, described in `lib/stackacres/gatherings.ts`: lines for all thirty-three at each, news and overheard talk. A fifth is one more entry there and a line per person. The square is dressed from `lib/stackacres-td/gathering-dressing.ts`. Not built: toy boats, a thing to do together, and a record of having been.

**What the player gets.** Four evenings a farm year worth turning up for: planting supper, river day, harvest table, lantern night.

**Already there.** Seasons, weekly days, weather, town chatter.

**New.** One place dressed for the day, a gathering in the routines, two dozen lines, and one thing to do together. Lantern night: hang a lantern with someone's name on it.

**Persistence.** Which celebrations you came to, as A's moments.

**Performance.** Thirty people in one spot is the hardest case the crowd rules have. Test it before drawing anything.

**Old saves.** They join at the next one.

**Complexity.** Large.

**For Kayo.** A farm year is 56 farm days, about 14 real hours. Celebrations must repeat well, and missing one must cost nothing.

## G. Farm visitors

**Built so far.** One friend on about one ordinary day in three, to the west gate and back, with a call on arrival and their own lines out there. Not built: walking up to a particular crop or building, and remembering the last visit.

**What the player gets.** Someone from town walks up to your gate because they wanted to see you.

**Example.** Luis arrives, looks at your actual tomatoes and says what he thinks. If you grow none, he brings advice, not praise.

**Already there.** Routing on the Homestead, Beara and Pierre's routines there, crop and building state.

**New.** One visit on some farm days, from someone who is already a friend. They pick a thing you really have and walk to it. They wait at the gate if the way is blocked.

**Persistence.** Day of the last visit.

**Performance.** One more walker on the farm. The route must follow the player's own layout.

**Old saves.** Visits begin at the next friend's free day.

**Complexity.** Medium. Players can move the Barn and Workshop, so visitors must ask where a building is, never assume.

## H. Business recognition

**Built so far.** Marlowe greets the owner as the owner with the till's real figure, and the Market's speaker announces its owner. Not built: customers mentioning what you sold today.

**What the player gets.** The town treats your shop as yours.

**Already there, and started.** People know which businesses you own. Quinn, Pierre, Mateo and Pablo each have a line.

**New.** Customers mention what you actually sold today. Staff greet you as the owner at the door. Mr. Marlowe talks to you as an equal after the sale.

**Persistence.** None. Today's sales are saved already.

**Performance.** None to speak of.

**Old saves.** Works at once.

**Complexity.** Small. No effect on takings.

## I. Community history

**Built so far.** Umar reads the book from what the save shows. Not built: a book to open at the hall, dates for each repair stage rather than the latest, and pictures.

**What the player gets.** A town book at the hall: the day the shelter roof went on, who helped, what it looked like before.

**Already there.** Repair stages, the postcard camera, the Chapters card.

**New.** A page per real moment, written by Umar, using A's list.

**Persistence.** Read from A. Nothing of its own.

**Performance.** Loaded when opened.

**Old saves.** Repairs made before A exists have no date. The page says "before the book was started" and never invents one.

**Complexity.** Medium.

## Pull requests

Each is worth having without the next. Kayo prefers fewer, larger pull requests, so neighbours on this list can share one.

1. Done in #1053: remembered gifts, with a line for everyone.
2. Done in #1053: all eighteen stories. **Play them.**
3. Done in #1053: thanks for each repair, and tenants who know their landlord.
4. Shelter and Market: what each stage sounds like. Each stage already changes how its building looks, and has lines of its own since #1053.
5. Done in #1053: farm visitors, as far as the gate.
6. Done in #1053: owner's welcome in the three businesses.
7. Done in #1053: ten pairs of friends, one new meeting (Dev and Elsie at the well), and seven people who carry things, drawn with art the game already had.
8. Done in #1053: the town book, read aloud by Umar.
9. Done in #1053: all four gatherings, with the square dressed for each from art the game already had.

## What is still open

Each could be its own small pull request.

- **Small talk remembered on the server.** Which everyday lines you have heard lives on the device. It needs a table of its own, since eleven neighbours and four shopkeepers are not in the friendship table.
- **A day that changes for the other fourteen stories.** Four do now. People with a repair-stage day of their own (Ada, Kito, Rhea, Vince, Yusuf, Umar) need the two kinds of change to combine first.
- **A changed day on market, church and gathering days.** Those days are built from the person's ordinary one, so Mateo still opens at six on market day.
- **Two people arriving together on purpose.** Pairs meet where their days already cross.
- **A sound for each repair stage.**
- **Customers who mention what you sold them today.**
- **Toy boats on river day,** and anything to do at a gathering beyond being welcomed.
- **Dev on a foggy day.** He talks about them on clear ones. Showing one needs its own design, and care.
- **Portraits** for more than Ray, Cora, Marlowe, Beara and Pierre.

## Decisions for Kayo

1. Do storylines give keepsakes, or is the scene enough?
2. May friendship rise from anything but gifts, such as a finished scene? Today it can't, and nothing here assumes it.
3. Should the eleven neighbours and four shopkeepers take gifts?
4. Which five people get portraits next? Suggested: Elsie, Jonah, Ada, Vince, Mateo.
