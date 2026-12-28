# StackAcres playtest kit

[Download the blank workbook](stackacres-choice-test.xlsx) · [Design and research](stackacres-depth.md) · [Launch checks](stackacres-sprints.md#verification-for-stackacres)

**Start with the bakery pilot.** The workbook has one tab per test and a Results page that totals the entries. Make a copy per round. Use one anonymous code per person per test and dropdowns for scored answers. Keep notes short and free of names, contact information and account IDs. Do not commit completed sheets to the repository.

## Run a fair session

1. Recruit consenting genre players outside the project. Mix experienced and casual players. Keep employees, developers and agents in the technical check group. Use test profiles, identical written instructions and equal compensation regardless of choices.
2. Record build IDs, device and input, locale, starting save, connectivity problems and any assistance. Reset the save between participants. Use a real phone for touch results. A phone-sized browser is useful for layout. Keep its results separate.
3. Read the same introduction. **“We’re testing the game. You can stop whenever you want. I’ll be quiet while you play. If something gets in the way, tell me what you were trying to do.”** Ask permission before recording anything. No recording is required.
4. Give the task once. If someone asks for help, ask what they expected, record the first obstacle, then help if they want it. Mark the result Help. Never suggest they try another order or point out a missed feature during free play. Ask questions after the choice.
5. A price, inventory, save or payment error ends that test. Record the exact action and observed result using a test profile. Reproduce and resolve it before inviting more players into that build.

## Bakery pilot

**Question.** Can a player independently complete an order and then decide if they want to bake again?

- Start with ten new bakery players, five per build. Shuffle assignment within each device type. Keep one build per player. Use [43822be9](https://github.com/Nikkayowill/poker/commit/43822be9) for Prior and the depth PR for Receipt, or two builds of the same base that differ only by this change. Record the actual commits. Never overwrite another person's worktree.
- Use separate fresh saves at the bakery door, no orders taken, no recipes learned, the same balance and sufficient farm time before midnight. Use the same seed if fixtures allow. Otherwise note the requested mix, amount and browning so a harder ticket is visible. No owner privileges or unlimited Gold.
- Say **“Work a paid shift here and get one customer their order.”** Allow up to six minutes for the first delivery. If the player stops or needs help, keep the row. Mark First served as Alone, Help or No.
- After a successful delivery, say **“That’s the end of the task. You have up to four minutes to do anything you like, including stop.”** Step back. Set Free choice to Yes only for independent service with the full option available. Choosing to stop early counts. An interruption or coaching does not.
- Mark Took next only when the server has issued another ticket, through any route. Mark Finished next when that guest is served inside the window. If the player leaves or collects and stops, enter No twice. If they collect and then bake, count what they actually did. A person who stopped because they misunderstood the controls needs a note.
- Then ask **“What did the customer think? What would you change? What would learning a second recipe do? What happens if you leave with wages in the till?”** Mark Next effect clear if they describe the wider pour target. Mark Could stop Yes if they understand they can leave, keep wages and return. Quote a few words about their decision.

**Review both denominators.** Report independent first deliveries out of everyone assigned and second deliveries out of eligible players. Also report second deliveries out of everyone assigned. If one build needs more help, investigate the missing first deliveries before interpreting the other counts. Keep “I enjoyed it and finished” distinct from “I thought I had to.”

## Fresh farm check

Use the Farm tab with a different group, initially three phone and three desktop players. Start on an empty farm with the normal opening. Say **“Get this farm started, make your first sale, then leave and come back.”** Allow twenty minutes and record any time spent waiting. Compare the correct farm, inventory and Gold before and after reopening. Ask **“What would you do next, and where would you go?”** A plan other than bread can be clear. If you then ask someone to make flour, record that as a separate directed task.

## Whole game comparison

Use players who have not seen the bakery pilot. Start with six farm players and six shop players. Pick one accessible comparator per group that its members would plausibly choose. Use legitimate player access. Give each game the same time, platform, equivalent starting progress and entry point. Keep fresh starts separate from prepared saves. Neither title should be singled out as the team’s game. Brand recognition is still possible.

1. Record what they already play and how familiar each game is. Randomly assign half of each group to StackAcres first and half to the other game first. Give 12 minutes in each, with a short break. Do not steer people to the bakery in the whole-game test.
2. Provide equal access to both titles from a neutral starting screen. Say **“You can play either game for ten more minutes, or finish now.”** The first title voluntarily opened for play is the free pick. An explicit decision to stop counts as Neither. Leave missing answers blank. If a title is unavailable or a crash prevents a fair choice, mark Comparable No and retain the reason.
3. Afterward ask **“What did you go back to do? What almost made you choose the other one? Was anything getting in your way?”** Record the player's words before interpreting them.
4. In an optional second session 48–72 hours later, offer the same two saves and the same free choice. Do not assign tasks first. This measures a repeat choice under test conditions. It cannot establish organic retention. Leave Later pick blank for a missed session.
5. Report the actual counts by audience, comparator, first exposure and familiarity. Include Neither and missing follow-ups. Check whether the answer reverses when StackAcres is played second. Avoid pooling unlike comparators into one win rate.

## How to make a decision

These are proposed review rules for a small pilot, not industry benchmarks.

| Signal | Action |
|---|---|
| Two independent players hit the same clear obstacle | Reproduce, fix the smallest cause and repeat the affected task. A single confirmed save or currency failure takes priority. |
| More orders started but the same or fewer finished | Check which step lost players and whether they felt obliged to continue. Keep rewards fixed. |
| More completions with clear understanding and no repeated pressure or exit issue | Keep provisionally. Retest with new players and a later choice. |
| Preference varies with order, device or prior familiarity | Report the split. Correct the confound or recruit a better-matched group before expanding. |
| Players pick the other game for a specific experience | Trace that need to one sprint. If StackAcres already offers it, observe discovery before building more. |

Five people per build can expose problems but cannot establish superiority. For a larger comparison, set the meaningful difference, sample size, primary outcome, exclusions and stopping rule **before** collecting the next round, using the pilot to estimate variability. Keep opt-outs visible.

### One-page report

- Builds, start conditions, input and device
- Participants per group, exclusions and reasons
- First independent deliveries ___ / ___ and second completions ___ / ___ eligible, ___ / ___ assigned
- First sales ___ / ___ and matching reopened saves ___ / ___ checked
- Free picks by audience and game, including Neither. Later paired choices ___ / ___ and missing ___
- Most common obstacle, one supporting quote and one counterexample
- Keep, revise or drop. One next change, owner and date for rechecking
