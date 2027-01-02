# StackAcres launch sprints

The one list of launch work. Claude and Codex both read it before starting and update it in the same pull request as the work.

**Rule until launch:** no new gameplay. Only core loop integrity.

## Before starting

1. Run `git fetch`, `gh pr list` and `git branch -a`. Check the item is not already built.
2. Branch off `origin/main`. Write the branch name next to the item.
3. When it works, commit, push and open a pull request. Work left only in a folder counts as not done.

## Live Homestead opening · `feat/acres-live-homecoming`

- Follow the live Homestead from the pond to the farmhouse and back over the dock for the title. Keep the existing soundtrack, coach and wardrobe animation. The map supplies water, weather, chimney smoke and window light.
- Stage a temporary dirt road, fence, flower boxes and cart with the game’s own scenery. Hide the regular actors, HUD and speech bubbles while Ray welcomes the farmer. Leave the save, collision tiles and clock alone.
- Replay with `?intro=1`. Checked four landscape sizes, Restart, Escape, Skip, music changes and a recorded run through the natural end in Chromium. The lane and camera masks cleared and gameplay zoom returned. Physical phones still need checking.
- 260 focused tests passed. TypeScript and targeted ESLint passed. `pnpm test:acres` had 529 passes and 3 skips.

## Ray’s roadside welcome · `fix/acres-ray-opening`

- Keep the coach stop in a wide shot. The new pixel coach has turning hubs, folding doors and a step that comes out when the doors open. Ray and the farmer stay at twice their original sprite size, down from the old 5× close-up.
- Read the current game animation tags and cell offsets. The farmer uses all eight walk poses. Ray shares the town atlas and skips duplicate frames. Match the 16 boot contacts to the existing audio. Drop the full-frame pixel readback and palette conversion.
- Ray points out the barn, the letter and the starter radishes. His speech box leaves the barn and both characters visible. Replay with `?intro=1`.
- 235 focused unit and stylesheet checks passed. TypeScript and lint passed. `pnpm test:acres` had 529 passes and 3 skips. Checked the speech layout at 568 × 320, 844 × 390, 960 × 540 and 1280 × 720 in Chromium. Verified Restart, Escape, Skip, the audio handoff and a full run through to gameplay in Chromium. Physical phones still need a check.

## Title notice and Play cards · `codex/acres-dismiss-cookies`

- Got it clears the cookie notice on the title and rotation prompt. The browser remembers the dismissal for that site when local storage is available. The standalone site keeps Privacy, Terms, Help and Support accessible.
- Use the Homestead title scene and pixel wordmark on the phone Play card and desktop lobby tile. Chromium loaded a 59 KB version of the scene for the cards.
- Six focused Chromium tests passed. Also checked both beta access states and the standalone footer before and after dismissal at 568 × 320. TypeScript and lint passed. `pnpm test:acres` had 529 passes and 3 skips.

## Homestead farm title · `codex/acres-title-sunrise`

- The title, loading screen and rotation prompt use a still frame from the running Homestead. The beta counter, Play button and lower controls share the horizontal centre of the original pixel wordmark. Fixed highlights give the controls a glass sheen. The phone crop keeps the farmhouse door visible beside the menu.
- Staged the farm in a local in-memory scene with the game's own WebGL water, Mana Seed grass, LimeZu scenery and east-facing LPC farmer. The barn starts at tile (42, 8), the coop at (32, 10), and the corn, tomato and wheat plots at (34, 20), (40, 20) and (46, 20). The scene changes only exist in the screenshot.
- Captured `public/brand/stackacres/homestead-shore.webp` directly from Phaser without the HUD at 1728 × 972, 2× zoom, fair weather at 1 pm, farmer at (166, 126) and camera centred on (432, 243). Verified that the lossless WebP preserves every RGB pixel.
- Checked both addresses locally in Chromium at six sizes. The standalone sign-in panel opened. Five focused browser tests passed for the menu, privacy notice, rotation, loading, retry and return to the arcade. `pnpm test:acres` had 529 passes and 3 skips. Lint passed on the changed components and tests.

## Public policies and player help · `docs/onsite-refresh-jan`

- Explain farm access, browser storage, cross-site sign-in, playtime, refunds, save removal and account deletion across Help and Legal. Link Help from the farm site. Keep live prices at checkout.
- Version the six legal documents. The same four documents still require checkout acceptance. Show all four links when buying the farm and keep Manage membership available while updates are pending.
- Checked public links, the purchase and refund routes, `pnpm test:acres`, and focused Chromium tests for the legal pages, membership controls and farm cookie notice. Production deletion timing and the source of the isometric plant pack remain unconfirmed.

## Playtest review · `codex/acres-playtest`

- Below 15% energy, Open Lunch Bag appears under the energy meter when food is packed. It opens the Bag with the first serving focused. In Chromium, a player at zero energy in town used the shortcut, ate Bread for 20 energy, then reopened the Bag normally and ate Seared Meat for another 12.
- The goal for building or selling at the Farmers’ Market leads to Your Booth. The seed goal still leads to Cora. The energy meter and item guide explain campfire cooking, snacks, packed meals and Bakery prices.
- Eight focused Chromium checks passed across the review runs. They covered a sale from Ray’s radishes, the next goal while Wheat grows, a Bakery purchase, grinding and baking, machine prices, campfire and stove cooking, eating in town, and Earl reaching a planted tile and watering the crop.
- StackAcres rules and services had 3,760 passes and 115 skips. The separate `pnpm test:acres` run had 526 passes and 3 skips. TypeScript and lint passed for the review. Apply the booth, lunch, sandwich and Bread order migrations before release.

## Beta spots · `feat/acres-beta-spots`

- Show approved testers out of 15 on the title, lobby tiles and Admin. Pending requests stay in the queue. Revoking access frees a spot.
- Apply `20270102015617_stackacres_beta_capacity.sql` before deployment to enforce the limit across simultaneous approvals.
- Checked the last spot race and reuse in disposable Postgres, the aggregate response in `pnpm test:acres` and the title, lobby and Admin counters in Chromium.

## Private beta by account · `feat/acres-account-approval`

- Share https://farm.stackchips.app/ with prospective testers. Anyone can see the title. Play asks guests to sign up or sign in. A verified account can request access once. Match the Player ID privately with the tester and choose Approve or Decline in Admin. Search the player list to revoke or reconsider a decision.
- Apply `20270102004650_stackacres_private_beta.sql` before deploying. Verified accounts with an existing grant and a matching latest positive admin audit record keep access. Everyone else needs approval. Neither the previous free setting nor a purchase grants entry. Checkout is closed during the beta.
- Checked access, saves and payments with `pnpm test:acres`, a disposable database and focused Chromium tests. Browser tests simulate the account locally. Check email confirmation on the deployment with a real test account.

## Campfire and snacks · `codex/acres-playtest`

- Set up a free campfire on the Homestead from the Bag and tap it to cook. Quick snacks also work at the starter stove without buying an Oven. Both work at zero energy.
- Eat straight away or pack up to three portions in the optional 2,000 Gold Lunch Bag. Grilled Fish and Bread Bites restore 10 energy each, Seared Meat restores 12 and a Meat Sandwich restores 25. Apply the sandwich migration to spend both ingredients together.
- Two focused Chromium tests covered the fire and stove and eating packed food in town. The packed-food check started with 3,000 Gold to cover the bag and Bakery purchase. Checked sandwich preparation in a disposable PGlite database.

## First farm investments · `codex/acres-playtest`

- A new account already gets 2,000 Gold once in memory and Postgres. Save slots share that wallet. Ray now gives three radish seeds once per farm, with no ready-to-sell carrots. Existing goods and Gold stay put. The optional list can point to the free license and 5 Wood booth while seeds grow. At zero Gold with no seed or crop, it points to unbaited fishing and accepts even one small catch as worth selling.
- The Workshop costs 500 Gold, the Feed Grinder rises from 200 to 600 and the Oven from 500 to 1,000. Together they cost 2,100 Gold, 39 Wood and 12 Stone. The Grinder opens corn and green beans, the Oven opens eggplant and broccoli. The Lunch Bag stays at 2,000. A Copper Watering Can at 3,000 waters three beds at once and a Steel Hoe at 4,000 sows three.
- An example with no other earnings, mild weather, daily hand watering, no lucky picks or discounts and all seed planted on day one gives 12 Gold from Ray’s radishes on day two and 96 net from four carrot beds on day three. Deduct 3 for one wheat seed and 2,100 for the buildings to leave 5. On day five the bed gives four Wheat. Grind three (21 Gold raw) for one Flour (24), then bake for 30 seconds for two loaves (26 total at the booth or 40 energy). Supply Board orders for 2, 4 or 8 Bread pay 30, 60 or 120 Gold when posted. Store Bread costs 40 each. Apply the new Bread order migration before enabling these orders.
- Farming and Husbandry each add half a percentage point per level to the chance of extra goods in their own harvests, up to five points. At 15 and 60 XP the Trowel goes from 6% to 6.5% and 7%. No change to cash per item, hunting, animal costs, business prices or the daily crop payout rule.
- The first three catches widen the fishing bar by 1.5% of the track (was 0.6%). Twelve catches reach 2% and level ten still reaches 6%. A model of 20 casts at five energy each estimates 69, 113, 163 and 265 Gold for short, mid, long and baited perfect casts. These use 20,000 samples per style, seed 1, both waters, assumed misses of 30%, 20%, 10% and 5% and 2 Gold per bait. The model assumes about seven minutes of casting. These figures describe different player inputs, not guaranteed earnings from leveling.
- Checked farm rules and service actions, the opening model, `pnpm test:acres`, types and lint. An isolated PGlite check accepted Bread and legacy orders and rejected an unknown good. No live balances or production database were touched.

## Five playtest fixes · `codex/acres-playtest`

- Preview outfits in the mirror as you change them. Retry a failed wardrobe load without losing the saved look.
- Open the Workshop on Machines. Goods and tools have their own tab. Choose one batch or the largest available load of Flour or Cattle Feed, then tap the handle around the wheel. The fourth tap spends the grain and gives the goods. The grinder no longer starts itself. Old batches still finish and pay once.
- Grill a fish at the stove or an outdoor campfire for 10 energy. Buy a Lunch Bag for 2,000 Gold at the General Store and pack up to three servings for later.
- Buy Bread at the Bakery for 40 Gold. Get a free selling license at the Post Office and build a booth for 5 Wood beside Cora at the Farmers’ Market. Sell farm goods there. The Grain Elevator and Sale Barn keep their trades.
- Earl follows a walkable route to each reachable bed on the saved Homestead. He skips blocked beds, accounting for fences, sprinklers, buildings and cleared ground.
- Checked the farm rules, server actions, saves and access. Focused Chromium runs covered the mirror, grinding and baking the first loaf, and licensing, building and selling at the booth. The new database functions were checked in disposable PGlite databases.

## Smoother outdoor frames · `codex/acres-frame-spikes`

- Reuse prepared walking routes for each map until the blocked tiles change. Refresh known schedules over several frames and resume checks for visitors on the next frame when the 3 ms planning allowance runs out.
- Draw water only around visible wet cells. Skip more off-screen scenery and treetop lighting, cache prop opacity for taps and fades, and let player input take priority over periodic React clock updates.
- Apply the intended desktop follow zoom on first entry and keep the farmer on one screen pixel during centred follow on odd-sized canvases. The initial desktop view can show more of the farm. Touch zoom and movement speed are unchanged.
- Checked the camera, scenery, routes, water, town hours and StackAcres saves and access. The [performance probe](stackacres-performance-benchmarks.md) ran on desktop Chromium with hardware WebGL and a new save. Real phone frame pacing still needs a hands-on check.

## Home screen install notice · `codex/acres-install-notice`

- Keep the install notice, button and guide hidden by default. Set `NEXT_PUBLIC_STACKACRES_INSTALL_AVAILABLE=1` and redeploy after verifying installation and reopening from the icon on the live site using a physical iPhone and Android phone.
- A first-party cookie remembers when the player dismisses the notice or opens the guide. The install button stays available. Desktop and installed launches skip the notice.
- The notice appears on the title and rotate screens when enabled. The guide uses instructions for the current browser and offers a direct install only when the browser supplies it.

## Public kitchens and Market hours · `fix/acres-job-entry`

- Enter the restaurant and bakery freely. Tap Marlowe at the desk to shop, collect wages or buy the business. Ask about work and accept his offer before starting the first paid order at each venue each farm day. Unfinished orders keep their deadlines.
- Nell serves customers at the General Store counter. The Market admits players and shoppers from 6 AM until 10 PM. Players already inside can finish up and leave. The staffing schedule and announcements follow the same hours. The owner’s real-time till rates stay the same.
- Checked both venues, declining an offer, collecting bakery wages, purchases, bread, the clerk and opening and closing in focused Chromium runs. Unit tests cover missed conversations, changing venues, new days and payment retries. Ran `pnpm test:acres` against the local memory store.

## Farm menu and Lunch Bag · `codex/deep-woods-encounters`

- Give Farm menu sections equally spaced icons and labels. Keep six sidebar entries. Items opens one inventory. Select any item directly, or filter the list by Lunch or Fish. Pack food from its details and open the Fish Log from the Fish filter or a catch. Friends shows town relationships and story updates. Keep the Bag and low-energy shortcut available. Use the same three meal slots, energy readout and Pack buttons in the Bag, Farm menu and kitchen.
- Keep desktop keyboard and controller settings and their shortcuts out of both mobile settings menus. Keep touch controls and gesture help available.
- Show which meals can be packed, the energy each serving restores and where to get a Lunch Bag. Keep cooking available without a bag and show packed food on the house’s Eat tab.
- Align tool icons, shop and house tabs, and the hunting prices and buttons. Give binoculars and the Lunch Bag their own artwork.
- Checked the stove, free campfire, packing and eating in town, full bag, short-phone menu, touch scrolling, desktop controls and General Store in Chromium. Phone checks use touch emulation.

## Deep Woods encounters · `codex/deep-woods-encounters`

- Rebuild the Deep Woods around Bramble Warren, Birch Meadow and Alder Wallow. Add the ridge loop, creekside return and named Map landmarks.
- Let wildlife and trails appear on the farm clock. The player can explore, spot animals and leave through the gate. Energy is spent when the player raises a weapon on a band and the farm accepts the attempt.
- Move the Far Field's Hunt menu to a Field guide with gear, journal and practice. See the [research and playtest plan](stackacres-hunting-design.md#deep-woods--january-map-pass).
- Checked unarmed exploration and gate travel, bow harvest and save, delayed shot settlement, and phone rotation in Chromium. A physical-phone playtest is pending.
- Sell binoculars once per save for 150 Gold under Hunting at the General Store. Apply `20270102155739_stackacres_binoculars.sql` before release. Wildlife and direct aiming remain available without them. Checked the store purchase on touch, duplicate charges and insufficient Gold in the service, and ownership across saves in disposable PostgreSQL.
- Add binoculars for a closer look in Deep Woods, one animal mark and a handoff to the equipped weapon when the same animal is visible and in range. Checked the aim handoff in Chromium and the buttons at 568 × 320 with emulated touch.

## LPC farmer and Market motion · `codex/acres-lpc-motion`

- The farmer uses LPC rod poses in all four directions. The float leaves the painted tip on the forward stroke. The fish and fingertips follow the same pose as the farmer straightens and holds the catch at chest height. [North cast preview on both bodies](../art/stackacres-td/lpc/north-cast.gif) uses the wardrobe sprites and a simplified float and line.
- [Net cast preview on both bodies](../art/stackacres-td/lpc/north-net.gif). The farmer gathers and spreads the mesh with both hands, then releases it after 340 ms. The handline follows the grip as the net opens. The preview uses a simplified handline.
- Restore the eight-frame stride, time footsteps to contact and keep the stride through turns. Water starts at the spout.
- [Two-handed overhead swings](../art/stackacres-td/lpc/overhead-swing.gif) use eight poses in each direction. Both hands lift above the head, pause and drive down to contact at 240 ms. The axe hits at trunk height and the hoe and pick strike the ground.
- Planting has a seed toss. Harvesting grips the crop at 160 ms, pulls it free at 340 ms and catches it at 510 ms. Berry picking uses the same reach. Hoeing throws clods and chopping and mining have a short recoil.
- Market shoppers keep their hands on the handle and the wheels follow their pace. Each of the [six checkouts](../art/stackacres-td/lpc/checkout.png) has a separate chair that shows only when the till is empty. The register, groceries and counter stay in front of the clerk. The clerk sits between scans and gets up to leave. [Field and Market preview](../art/stackacres-td/lpc/field-market.gif) shows the sprite poses together on simplified backgrounds.
- Checked the checkout and cart in Chromium, the wardrobe and animation tests, `pnpm test:acres` and focused Chromium checks for cast distance, the north cast, landing or losing a fish, switching gear and retrying with the net. Gameplay rules are unchanged.

## Kitchen garden weeds · `feature/acre-blooms`

- Use the current LimeZu grass, wildflowers and mirrored grass for the three starting weeds. Check that each has a distinct outline on the existing Mana Seed lawn. Keep the atlas, placements, tap targets and clearing rules unchanged.

## Outdoor grass and LPC cast · `codex/acres-art-rollout`

- Extend Gentle Forest v01 grass to the City, Roadside, Far Field and Deep Woods and regenerate their map thumbnails.
- Switch the farmer, town cast, Market clerk and dialogue portraits to LPC. Keep the atlas frame IDs, outfit slots and earned cosmetic IDs. The mirror has two adult bodies and separate tops, bottoms, shoes, facial hair, glasses and neckwear.
- Give the farmer the same 48px LPC proportions and foot anchor as the cast. Pull outdoor desktop follow back half a step, keeping phone and indoor defaults.
- Show all 55 portraits in the appropriate dialogue, People, staffing and customer views. The mirror renders a four-way close-up of the selected look and accepts custom colours on tintable pieces. Keep old colour IDs and cosmetic unlocks.
- Verified the five outdoor maps, Market and saving and reopening a customised look in a disposable Chromium preview. Checked portrait sheets, wardrobe, camera and StackAcres save and access tests.

## Seasons soundtrack · `feature/acre-seasons`

- Play Micah Fischer’s Seasons Music Pack from the title and save picker through the farm. Keep StackChips music in the lobby. Use the farm’s music preference throughout StackAcres.
- Match the score to the calendar, weather, clock and shops. Re-score the arrival film with Early Morning and align the 16 steps to the existing animation. Keep farm action effects. Remove continuous noise and let Rainy Day + FX supply the rain outdoors.
- Rebuild the mixes using [the audio notes](stackacres-audio-audit.md).

## Homestead grass and low plants · `feature/acre-grass`

- Bake Mana Seed Gentle Forest 01 grass into the green areas of the Homestead. Match the existing weeds and small bushes to the grass while keeping their silhouettes, flowers and positions. The golden fields, water shader, farmer and movement grid stay the same.
- Check the garden, dock, porch, forage bushes and woodland clearing in Chromium. See `art/stackacres-td/PIPELINE.md` for the export step.

## Shoreline and lake rendering · `feature/beam-water`

- White foam now breaks in successive waves, leaving scattered froth between the incoming crest and the wash at the bank.
- Removed the painted turquoise streaks at the Homestead dock. Shallows blend into blue sooner, foam crests are white and swimming shadows fade with depth.
- The StackAcres map and its fishing scene use Phaser 4.3.0. The water follows the pond tiles and painted banks, with depth, two generated noise textures and lapping foam. Canvas keeps the painted ground. Fishing and movement rules are unchanged.
- Checked the shore distance transform, the Homestead dock in Chromium and the StackAcres save and access tests.

## Farm controls and longer conversations · `codex/acres-polish`

- The farm groups Gold and energy and marks low energy. The Bag groups tools and focuses the equipped tool. Shops show the balance after a proposed purchase or the shortfall. Settings has shortcuts for the available controls. The dialogue dock frames existing portraits and gives long replies room to wrap and scroll.
- The artwork comes from existing LimeZu Style 1 exports. The original pack stays outside the repository. See `art/stackacres-td/brand/mui.py`, `portraits/speech_box.py` and `portraits/portraits.py` under the same art root.
- All 33 townspeople have more to say. New details become eligible after 20, 40 and 60 days of talking with that person. Twelve scenes across six people have more choices. Returning conversations rotate topics and avoid repeating standing requests. Memory still holds 40 keys per person.
- The seeded 90-day check in `lib/stackacres/talk/talk.test.ts` follows visible replies to the everyday question. On days 11–90, the sum of distinct answers per person rose from 212 to 414 with this schedule. This measures variety in one simulation. Check pacing and the five UI changes on a small phone during beta.

## Paid order review wording · `claude/dec31-4`

- The order review names the third goal as the guest's request, and calls the order's figure a wage still to collect. The average shows the Gold it added. Scores, stars and pay are unchanged.

## Night light past the map edge · `claude/dec31-10`

- Zoomed out in the thicket, roadside or Far Field, the forest around the map stayed daylight-bright at night. The outdoor tint now reaches as far as that forest does; rooms are unchanged. A treetop’s sunlight now jumps with its tree under the axe, where it used to stay behind. Unit tested, and looked at at 844×390 and 568×320. Still open: the rain cloud in `rain-layer.ts` stops 160 px past the map too, which leaves a faint edge on wet days.

## Thumb stick release check · `claude/dec31-9`

No fault reproduced, so the game is unchanged. A new browser check covers the stick at 844×390 and 568×320, with its centre fixed and following the thumb: turning while held, lifting far outside it, a second thumb on it, a cancelled touch, window blur, a hidden tab, the map opening over a drag, and turning the phone. Emulated Chromium only.

## Home cooking and playtest follow-up · `codex/acres-finish`

- Spend one energy per home dish batch. Players can eat or rest and keep cooking without a daily limit. Practice is free and hand scores are for feedback only.
- Check joystick movement on an open lane, tree taps with a settled camera and clear trunk, and a clean shot after the minimum stalk time.
- Keep the townspeople’s existing backstories. The production reset email now uses the app code and browser link from the recovery template.

## Home kitchen at zero energy · `codex/dec31-kitchen`

- Show the ready highlight and flour cost only when the dish can be cooked. Free practice at zero energy no longer warns that it will use flour needed for a town order.

## Overnight regression follow-up · `codex/acres-wrap-polish`

- Preserve core key bindings when moving a key to an empty shortcut. Enter and Space still activate a focused control, and resizing preserves the requested zoom step.
- Resume ambience with fresh cue timing after unmuting. Keep the current seasonal audio and lighting renderer. Check that the map generator omits glows from absent lamps and from the animated mill facade.
- Point the chapter journal at ripe wheat, seed on hand, or the market. Keep the current first-days and animal guidance.
- Exercise the first loaf across farm visits. Performance samples record the weather in each area and reject a walking sample with no movement.

## First loaf on a returning farm · `codex/dec31-journal`

- When another recipe occupies the Feed Grinder or Oven, the journal names the batch and explains what to do when it finishes. Directions to collect it appear once it is ready. Farmers with Flour can still go straight to a free Oven.

## Integration playtest follow-up · `codex/acres-wrap-review`

- Keep a queued sow behind its bed when the page closes. Show a pending hunt save as pending, and retain its replay.
- Let a focused checkbox or radio leave the controller active on an uncovered farm. Add the next-step tag to the existing mouse focus and second-finger handling.
- Put off farm visits during rain. The current paired conversations already cycle with the farm clock, and a held controller press stays with the menu until release.
- The older young-animal priority patch only moves a journal cue that the current journal no longer emits. The small-phone goal placement was integrated in #1069.

## Town Square interiors · `codex/premium-rooms`

- Nine interiors refreshed. The restaurant and bakery share an area ID but have separate floors, counters and furniture. The inn opens the Lantern Lounge. The gym, grocery, post office, grain elevator, general store and sale barn complete the set. Existing saves keep their fixture locations.
- Rebuild from the paid packs in `art/stackacres-td/limezu` with `python3 -I interiors.py <packs> <repo>/public/stackacres-td/areas lounge grocery gym postoffice elevator generalstore salebarn restaurant`, then `python3 -I anims.py <packs> <repo> grocery restaurant postoffice salebarn`. Include the Modern Interiors character generator’s premade 16×16 sheets for the service clerk.
- Draw small props on the native 16-pixel tile grid in `interior_details.py` and pack them with their furniture in `interiors.py`. Keep plate centres clear for food and group tools within reach of the person using them. The market numbers all six checkout variants in the same spatial order as the cashier and queue zones.
- The bakery and restaurant each have one flat entry runner. Keep it separate from the ground so the room composer can hide it whenever a player rug intersects it. Test both seat orientations and keep movable decor inside its allotted columns.
- The market has a staffed customer service hall beside the street doors. Tapping the counter gives visitors directions and takes owners to Stock. The animated clerk and dispenser are scenery. The original manager’s desk still opens Till.
- Use `wing` to connect additional rooms across a shared wall, or `setback` to narrow a frontage. The market and kitchens keep their original `mainFloor` limits for player furniture. Walking uses the whole expanded map. Measure usable room area by excluding blocked tiles, including the void between wings.
- For the next interior, design around its service flow. Give it a distinct floor plan and focal point, keep movable objects off the background, and check the entrance, service positions and exit in `lib/stackacres-td/town-interiors.test.ts`. Preview the starter furniture and animation frames together.

## Player-built Homestead · `feature/farm-clearing`

The 112×84 Homestead starts at a small porch clearing. Clear trees, brush and rubble for materials, then open **Bag → Build & arrange**. New pieces cost Wood and Gold. Carrying, moving and storing owned pieces are free. The generator uses seeded Reldens layers at export time. See `art/stackacres-td/limezu/homestead.py` for the recipe.

The Standard layout has a golden field, green banks and flowering oaks. Both grass and soil accept beds and buildings on clear, owned tiles. The creek stays near the eastern edge so a 73×36 rectangle south of the pond can be cleared for a single field or subdivided by the player. Existing obstacle IDs and acre boundaries stay in place.

The layout test checks day-one access across the creek, the saved Crop Fields deal and over 7,000 cultivable tiles outside paid acres. Five different pieces fit independently on 20 test sites after clearing, giving 1,860,480 layouts. These sites impose no in-game restrictions.

Migrations `20261229151702_stackacres_yard_pieces.sql` and `20261229151708_stackacres_woodland_greenhouse.sql` are applied to production. The second lets greenhouse coordinates use the expanded map.

## Homestead outbuildings · `codex/acres-outbuildings`

- The Homestead starts with the farmhouse, well and space for players to clear. Ray mentors the farmer around the Homestead. The Supply Board stands on Country Road outside the west gate. The Sale Barn handles livestock purchases and rentals. The General Store sells feed, tools and hunting supplies. The Workshop handles spade and axe upgrades.
- Bag → Build & arrange offers the Workshop for 24 Wood, 12 Stone and 500 Gold, and the Barn for 60 Wood and 6,000 Gold. The existing Log Shelter (`woodshed`) becomes a working Workshop. Placed and stored buildings retain their IDs and footprints. Moving, storing and placing owned buildings are free.
- The Workshop opens its workbench room and returns the farmer to the placed door. The Barn opens animal care. The Bigger Barn machine continues to provide the capacity upgrade.
- The export uses the original town detail sprites for the flowers and pier planter. Extract `public/stackacres-td/areas/city/props.json` and `props.png` from `8827d842` into a temporary directory and pass it as the third argument to `farmyard.py`.

## Purchase retries · `codex/astra-night-retry`

- A first 429 refuses a new purchase. After a lost reply or `stillSaving`, a 429 keeps the original key for Buy and for retries before leaving. The save-drain browser checks cover one Wheat seed and one Gold debit.
- Purchase receipts wait for confirmation. Retrying a Feed Sack after a refresh no longer previews a second debit or doubles the servings. The browser check follows the purchase through lost replies, a throttled retry, confirmation and reload.
- Feed and seed orders keep a separate retry key for each quantity. A refused two-sack order leaves the one-sack key intact, and leaving the farm retries each unresolved order.

## Save and payment reliability · `claude/inspiring-cannon-zs4v70`

- A resend that arrives while the first request is still saving is marked `stillSaving`. The screen keeps the key, so a second press cannot buy twice.
- A sale that cannot be paid no longer holds up other payouts.
- Harvesting, starting and collecting a machine, clearing land, foraging, landing a fish, feeding, watering, stocking a shop and settling a hunt are each saved whole or not at all, and materials for a purchase come back if it is cut off, once migrations `20261230185704` to `20261230185710` are applied. Until then the old separate writes run.
- `pnpm test:acres:db` builds a throwaway Postgres and runs every SQL test. Findings, open risks and what is unverified: [audit](stackacres-reliability-audit.md), [matrix](stackacres-reliability-matrix.md), [recovery testing](stackacres-recovery-testing.md).
- Still to do by hand: delete and remake a farm on the live site, and close a real phone in the middle of a save.

## Where it stands, 28 December

- Rows 8 to 48 are merged, through #1007, except those marked with an open branch.
- Every migration on main is applied to production, through `20261228013432`. Both sides hold 274. Do not reapply them.
- Kayo has not yet played the herds, the hunt, breeding or fishing on a real phone.
- Sunlight on the trees is drawn on the trees (#1010). Every swaying tree used to leave a pale copy of its top on the grass beside it. Unit tested, and looked at from morning to night at phone and desktop size.
- CI runs types, lint, unit tests, a build and the StackAcres database tests. It skips the browser tests.

## City exteriors · `feat/city-uplift`

- The 124 × 116 town follows a waterfall, river bend and fishing inlet. Four footbridges connect the hotel terrace, garden, market, hillside and orchard trails. The pier and fishing casts stay in place. Country Road leads into the retail street, with branches to the shopping centre garage, the planted roundabout and the fire station.
- The hotel has a clear six-tile forecourt. The farmers’ market sits below it on a separate cobbled green. The bakery, grocery, restaurant and gym are all within ten seconds of arrival at normal walking speed. The Sale Barn takes about 15 seconds.
- Tappable signs distinguish entrances, services, closed storefronts and home ownership. The map marks 17 homes. Both shopping centre doors open the General Store. There is one bakery. Ice Cream is closed. The Southbank coach is scenery. The supply truck stops in a bay opposite the grocery.
- LimeZu frames animate the waterfall, fountains, doors, traffic, signals, laundry and street life. The river uses a cropped native-resolution mask and reflection surface. Scenery and walkers outside the viewport are culled.
- City tests trace both lanes on the exported asphalt, check the truck route, compare facade pixels and check steps, four bridges, the forecourt and paths to every open tile.
- Migration `20261229151705_stackacres_southbank_homes.sql`, for the new housing list, is applied to production. The existing price, shelter requirement and hourly rent still apply.
- For an exterior art rebuild, use a checkout of [Reldens Tile Map Generator 0.69.0](https://github.com/damian-pastorini/tile-map-generator/tree/5bbd9fd41ed64f03c920e92d1c6d4443863f9e72) with `npm ci --ignore-scripts` in that checkout. Its pathfinder routes 23 approaches and its graph check rejects isolated ground. It runs only during export.
- In `art/stackacres-td/limezu`, start with a fresh `waterfront.mjs` export. Run `python3 -I city_districts.py <packs> <repo> <tile-map-generator checkout>`, then `python3 -I anims.py <packs> <repo> city` and `python3 -I overview.py <repo> city`.

## Shelter supper · `codex/dec31-shelter`

- The last shelter repair puts the cooking pot and picnic table on either side of the planter, below the chapel sign. Checked all four stages in daylight and at dusk in a 667 × 375 browser. A physical phone check remains.
- After a City rebuild, run `python3 -I art/stackacres-td/limezu/revival_props.py <packs> <repo>` on the finished district map. This preserves the existing paths, lights and seeded scenery.

## Economy model and money text · `claude/epic-faraday-tj1xlh`

- `pnpm run simulate:acres` models crops, animals, businesses and ten kinds of player from the game's own rules. See [the model](stackacres-economic-simulation.md), [audit](stackacres-economic-audit.md), [progression](stackacres-progression-analysis.md) and [recommendations](stackacres-balance-recommendations.md).
- Money messages corrected, and rates that follow the calendar now say real hour or real day. [What changed](stackacres-economic-audit.md#corrected-in-this-change).
- Land upkeep changed on 30 December: Kayo approved dropping the hen room and empty pen fees and left the rest to the engineer. Land upkeep is 40 Gold a real day per bought acre, and hens and the crop field no longer add to it.
- Grown animals age by the batches they give, not by days played, so a cow is worth the same however her owner plays. Kayo approved the rule on 30 December. Hens give 140 batches, sheep 120 and cows 96: the engineer's numbers. **Apply `20261230212413_stackacres_age_by_batches.sql` before deploying.** Until then no grown animal ages.
- [x] Crops pay 60% at the counters after 50,000 Gold a real day, and 17 homes is the most one player can own, both across all of a player's farms. [Approved by Kayo](stackacres-balance-recommendations.md). **Apply `20261230212414_stackacres_player_limits.sql` before deploying:** selling at the counters fails without it. The old `record_stackacres_sale` can be dropped once this is live.
- To check after launch: real daily crop sales in `stackacres_crop_sale_days`, and whether 50,000 is the right line.
- [x] Hogs and steers keep their usual meals in the Bigger Barn, so they reach full weight. Approved by Kayo.
- [x] The repair sheet says which goods count for the shelter and what a farm needs before the board asks for them.
- [x] The Farm Board only draws jobs the farm can do, and says when unclaimed Gold is lost.
- [x] The item guide lists every use of every good, and each skill says what a level is worth.
- [x] The model repairs the chapel before it buys a home, and reports town repairs, orders and Influence savings.

## Verification for StackAcres

- Keep routine local verification under five minutes. Run unit tests for the changed behavior. Use `pnpm test:acres` for saves, retries, access and payments. Cover deterministic rules in Vitest.
- Kayo checks gameplay and layout manually. For a first-day check on desktop or phone, create a farmer, open the starter pouch, plant, water, sleep, harvest, sell, buy seeds and reopen the save. Check the crops, inventory and Gold.
- For serious risks, use the relevant extra checks. `pnpm test:acres:integrity` exercises save interruptions, permissions and duplicate transactions with the in-memory server. It stops at the first failure or five minutes. Investigate the specific failure. For schema or payment changes, also verify the affected SQL cases on disposable Postgres.
- Other StackAcres browser specs are opt-in diagnostics. Run a specific one only when requested, for example `STACKACRES_BROWSER=1 pnpm exec playwright test stackacres-city.spec.ts`. A full browser run is no longer a sprint or PR requirement.

## To do, in order

| # | Work | Branch | State |
|---|---|---|---|
| 1 | Check the opening movie on a fresh farm, or add `?intro=1` to replay it. Try Restart, Skip, Escape, the farm mute and Play intro when the browser blocks sound. An existing save should skip the movie, even if the pouch is unclaimed. Then carry on into the farm | `fix/acres-ray-opening` | Full run into gameplay passed in Chromium. Check blocked playback and real phones. |
| 2 | On a fresh farm, follow the first-day check above. Find the Feed Grinder, make Flour and bake Bread. Record the first step that needs help and the Gold spent on equipment. Watch carrot income, bread sales and house rent, which changed in #953 | | Rules pass on a local server: 700 Gold on equipment, bread on farm day 6. By hand, the Feed Grinder is the first machine on the Workshop bench and was built for 200 Gold and 15 Wood. Still to do: a full run to the first loaf by hand |
| 3 | Build a coop, add four fence sections against it and buy a hen outright. Feed it, reopen the farm the next day and check progress, Straw and Gold | #958, #959, #960 | Done on a local server. It turned up fence, feed and placement bugs, fixed in these pull requests, all merged |
| 4 | Check bush movement and restaurant service by hand. Their browser checks timed out on 26 December | #979 | Done 27 December in a browser at phone size. Bushes let the farmer through. A paid order was cooked, served and paid 59 Gold; what got in the way is fixed in row 24 |
| 5 | Check the farm on a real iPhone and Android, portrait and landscape, including Add to Home Screen. Do this before ads | | Not done. Needs real phones. Include item 1 |
| 6 | Check that the live rate limit actually stops repeated requests | | Done 27 December. 45 requests on one connection to `/api/stackacres/save-slots` on the live site gave 30 answers, then 429s |
| 7 | Run the StackAcres checks in [the launch checklist](launch-checklist.md#stackacres) on the live site before opening invitations | | The rules pass on a local server. The entries on hungry animals and storage limits now match the game. Not done on the live site |
| 8 | Play the fishing overhaul by hand on a real phone: feel of the fight, sound, frame rate | #969 | Live, with its migration applied. Not on a real phone. See [fishing](stackacres-fishing.md) |
| 8a | Choose rod or cast net, target depths, time net pulls, track runs and complete Jonah’s notebook. See [research and playtest notes](stackacres-fishing-design.md) | #976 | Unit and balance tests pass. Needs a hands-on check at the lake and harbour on a phone |
| 8b | Read feeding signs, enter a three-cast derby, track the two named fish, inherit Jonah’s cane rod, haul pots on the farm clock from the skiff and pin catches at home | #976 | Rules tested. Check the release cues, skiff and trophy room on a phone. Trip progress stays on the device |
| 8c | Keep rod and net landings off planks and boats. Cast north from the Homestead dock, change direction and follow the landing marker. Review the tackle panel, underwater guide and catch card | #976 | Map and framing regressions covered. Isolated layout renders checked at phone and desktop sizes. Needs hands-on casting in the new preview |
| 8d | Keep the north-facing rod, folded net and handline at the farmer’s right hand and behind the hat through the cast | #976 | Reviewed frame renders and added checks for tool-free poses, grip and draw order. Needs a hands-on preview check |
| 8e | Aim on the water, use Smart Action to cast on phones and open the fishing kit for gear, depth and trips. Keep the desktop view clear for mouse and keyboard | #976 | Direction tests and isolated phone and desktop layouts checked. Needs a hands-on playtest |
| 8f | [Depth sprint 4](stackacres-depth.md#4-fishing--teach-a-recovery-the-player-can-use) · Fishing feedback for the next cast | `codex/acres-fishing-recovery` | Ready for review. Rod, net, depth and interruption messages checked with mouse, keyboard and emulated touch. Physical phones and unaided players still to check. |
| 8g | [Fishing](stackacres-fishing.md) · Cast from accessible banks on the Homestead, in the City and in the Far Field. Keep the dock and pier options. Show today’s best in Fish Log and Trips & records and acknowledge matching catches. The target resets at midnight UTC and awards no prize. | `codex/acres-wrap-fishing` | Integrated with the current controls, town orders and legendary release feedback. Both tools have clear lanes on all 12 stretches. Tested touch, keyboard, retry, recast and a simulated UTC rollover. [Playtest notes](stackacres-fishing.md#local-playtest) cover the fixtures and remaining physical phone and cross-device checks. |
| 8h | Fishing notebook · Point players to a City bank or pier for harbour targets and an inland bank or the Homestead dock for lake targets. Suggest the rod where the net won’t fit. | `codex/dec31-shore` | The phone Fish Log regression checks that the advice changes with the target across UTC days. |
| 9 | First days polish: a three step tour, Ray and the checklist say why each step matters, Cora's stall puts price, days and Buy first, a readable farmer creator with two darker skin tones | #971, #974 | Live. Seen in a browser at phone size, not on a real phone |
| 10 | One path for every farm purchase that costs Gold (`payForChange` in `lib/server/stackacres/payments.ts`), always on the Gold ledger. A failed purchase refunds once, and one cut off part way is refunded by the nightly sweep | #975 | Built and unit tested. No migration |
| 11 | A farm purchase that was saved is never refunded when only its answer was lost: the Lounge, Market, restaurant and 11 more, and the Market loan. Goods stocked in those three, a hunting tag and lucky dice aren't doubled that way either | #975 | Built and unit tested. No migration |
| 12 | Farm API routes run in Oregon (`pdx1` in `vercel.json`), next to the database. From Virginia each query took about 100 ms and a fishing cast took 2.7 seconds | #975 | Live. The site answers from `pdx1`. Still to do: time a cast |
| 13 | An action that worked is never run again because the farm couldn't be read back after it. Before, the player was told it failed and pressing again bought it twice | #975 | Built and unit tested. No migration |
| 14 | Crops and goods survive a database hiccup: a harvest where one crop fails still picks and shelves the rest, and machine output, wheat plots and cleared land try three times | #975 | Built and unit tested. No migration |
| 15 | A database failure part way through no longer costs a player: straw and feed go back when a meal fails, a swing at land costs no energy unless it lands, and goods or Gold being returned are tried three times. Found by running about 100,000 random farm actions on the in-memory server, many with a database call failing | #975 | Built and unit tested. No migration |
| 16 | Less waiting. Working out where trees and rocks stand took about 1.3 seconds on a server when the farm loaded, and phones run the same code. It now takes about 50 ms and puts every one in the same place. Planning where people walk, and every tap to walk, searches the map several times faster along the same routes. Each farm action also waits on the database five fewer times, down from 20 to 30. Picking or watering a full field no longer waits once per crop: 20 beds went from about 60 waits to 25 | #975 | Built and unit tested. No migration. Not timed on a phone |
| 17 | A tap on the world could also press whatever opened under the finger, such as a Buy button or a link out of the farm. `world-tap-guard.ts` stops it. The Lounge can be closed from the top | #977 | Built and unit tested. Try on a real phone: tap shop counters and doors |
| 18 | Admin sign-in can ask for a code texted to the admin's phone, through Twilio Verify. Off until all four settings are in Vercel. Steps are in `SECURITY-ACTIONS.md` | #977 | Built and unit tested. No real text sent yet |
| 19 | The farm keeps the server's time (`lib/stackacres/server-clock.ts`), so a phone with the wrong clock no longer shows crops as ready early or tended animals as untended. Animals sheet, Sale Barn, General Store and map tidied for a sideways phone | #977 | Built and unit tested. Not on a real phone |
| 20 | A smaller bakery with pickup service and one café table | #978 | Built and unit tested. Served a paid bread order for 37 Gold in a local 812 × 375 browser. [Room and service](stackacres-kitchen-expansion.md#the-rooms) |
| 21 | An account's first farm opens like a new one: farmer, film, then the tour, even after the poker tour. Ray's letter is on the step where it can be seen. Buying the restaurant, bakery, Lounge or a home takes a swipe instead of one tap. Tapping a growing crop says how long is left, or that the can is empty. The nightly recap, Workshop, Sale Barn, House and hunting guide fit a sideways phone | #980 | Built, unit tested and tried in a phone-size browser and with a mouse. Kayo to try on a phone |
| 22 | [Bakery stations, recipes and display sales](stackacres-kitchen-expansion.md#bakery) | #983 | Merged. Paid shifts, delivery, purchase and recipe carryover checked in local Chromium. |
| 23 | A new player sees the farmer creator and the opening movie on Farm 1. Before, only Farms 2 and 3 played them, and 24 of 26 live accounts had never opened Farm 1. The first tour card no longer covers the farmer | #979 | Played through in a browser at phone size. Not on a real phone |
| 24 | Twelve ways the farm screen got stuck, went stale or bought twice. A lost axe swing blocked leaving and sleeping, one failed load left the farm offline, turning the phone while asleep locked the bed, naming a farm or animal lost the keyboard, missing map files left the loading screen up for good, and a purchase resent after ten minutes was charged again | #979 | Each reproduced in a browser before the fix and gone after it |
| 25 | Three Gold leaks. Deleting a farm and starting again paid the Farm Board again, so each job now pays at most three times a period, once per save slot. The Lounge sold endless energy, so it now serves six snacks a day. Delivered ingredients cost 1.9 times their value, up from 1.5, because tips made a kitchen profitable with nobody cooking | #979 | Built and unit tested. No migration |
| 26 | What a new farmer ran into in the first two days. Walking past a door no longer goes in. A faraway tap on grass only walks there, where it used to dig a bed too. The first fish waits for the first press. Extra presses after a tree falls no longer walk the farmer off or dig a hole. The first-days list starts open, the Map names the shops, and the morning summary fits a phone. Townspeople no longer stand on one another, and closing the farm frees what the map was using | #979 | Played by hand in a browser at phone size, with unit tests for the rules. Not on a real phone |
| 27 | Working in the kitchen on a phone. Every room now starts below the clock and Gold buttons, which used to hide the stove and prep board. A paid worker goes straight to work, and the Shift board and Arrange buttons no longer cover the door | #979 | One paid order played from start to wages at phone size. Not on a real phone |
| 28 | Owning a business. The supply truck no longer parks on the farmer, the Market has one name everywhere, a new restaurant owner is told what the room still needs with a button for it, and the fridge can be stocked during service. Every dish has its own picture, and the kitchen and Workshop show one clear message at a time | #979 | Played by hand at phone size, with unit tests. Not on a real phone |
| 29 | Animals. An animal set down today can no longer count as lost "last night". A missing one is named in Ray's tips, the menu and the Animals page, with how to get it home. Tapping a hungry animal with no feed says so, where it used to dig a hole. The shop says what each animal needs before you pay (its building, how often it eats, and that sheep and cows take Straw with their feed). A harvest or a shearing now says what you got. Ray says when a hungry animal is holding something finished, and the old coop in the yard explains itself | #979 | Reproduced in a browser before the fix and gone after it, with unit tests |
| 30 | Taps and turns. Two berry bushes behind the house could not be tapped, because the house picture's empty corner took the tap and sent the farmer indoors; a tap now counts for what is drawn under it. Tilting the phone upright no longer throws the farmer out of the room he is in. The Market's owner is told to load the town truck on the farm, where it is, and not in Town Square. Arranging a room on a phone keeps it clear of the bar | #979 | Browser tests for the bush and the tilt, unit tests for the rest |
| 31 | The page a visitor buys from. It was a logo, a price and a button, and on a small phone the refund line was cut off with no way to scroll. It now shows seven pictures of the real game, what there is to do, and what the money buys, with the price and pay control in view on a sideways phone. Counts on the page come from the game's own lists (`lib/stackacres/store-page.ts`) | #988 | Built, unit tested, and looked at on a small phone both ways up and on a computer. The Stripe Price still has to be changed to $12.99 by Kayo |
| 32 | [Depth plan and bakery feedback](stackacres-depth.md) | #987 | Merged. Verified both receipt choices in Chromium. [Player comparison and workbook](stackacres-choice-test.md) await independent sessions. |
| 33 | Stone could run out for good. A farm's wild boulders hold 456 Stone and never come back, while the town repairs alone take 420. Five boulders in the yard now grow back in 18 minutes, saved per farm in the table the wild ones use, and cost energy like them. The Farm Board's "Go to Ray's Porch" job could not be finished, so it is now "Talk to Ray". Bread and stew jobs name the House, the Supply Board has one name, and each town repair says what it gives | `claude/practical-heisenberg-gonjyg` | Mined, talked and read in a browser at phone size, with unit tests. No migration. Not on a real phone |
| 34 | [Depth sprint 2](stackacres-depth.md#2-farm--find-the-first-independent-goal) · From a fresh farm to a goal of your own | `codex/acres-first-choice` | Ready for review. Verified the first harvest, sale, seed purchase and reload in Chromium with mouse and emulated touch. Baked bread on a separate prepared farm. Independent play and a physical phone remain open. |
| 34a | First-day guidance from Ray’s pouch to the General Store and Supply Board. Show fish in inventory, explain the kitchen seed unlocks and connect Earl and the chapter prompts to existing progress. | `codex/acres-connective-impl` | Unit and type checks passed. Measured catch and seed controls in Chromium from 568 × 320 to 1280 × 720. Physical phone and unaided play still to check. |
| 35 | [Depth sprint 3](stackacres-depth.md#3-farm-to-town--let-one-harvest-lead-to-a-decision) · Flour for the House, town order or bakery fridge | `codex/acres-flour-choice` | Ready for review. Verified baking, delivery, fridge stock, a changed order and reload in local Chromium. Independent choices and real phones still to check. |
| 35a | [Depth sprint 6](stackacres-depth.md#6-ownership--see-what-the-business-did-while-away) · Bakery stock and till | #1005 · `codex/acres-bakery-ownership` | Ready for review. Checked staffed, unstaffed and off-menu sales through reloads on desktop and touch emulation. Physical phone and player review remain open. |
| 35b | [Depth sprint 7](stackacres-depth.md#7-community--show-who-the-farm-supports) · Town delivery receipts | `codex/acres-town-receipt` | Ready for review. Checked Market deliveries, repair progress and recall after reload in Chromium. Shelter and retry coverage in tests. Physical phone and player recall still open. |
| 35c | Supply Board receipts show how many goods the Market or Town Shelter still needs for its next repair. The saved total stays visible when it meets or exceeds the supply goal. | `codex/dec31-deliveries` | Unit tests cover exact and excess supplies. Checked Market progress, retries, refusal and reopening in local Chromium down to 360 × 320. Physical phones still to check. |
| 36 | What the game tells the player. Ray's Shop has one name everywhere and is marked on the Map and the Barn; it was "Supply Store" on signs and "StackAcres Supply Co." at the counter, and nothing said it was in the Barn. Townspeople stop asking for a repair once it is done, and no longer say more goods are needed when enough have come in. Quinn asks for what the Supply Board takes. Repairs count goods, not "deliveries". The berry job says the bushes only help a tired farmer | `claude/practical-heisenberg-gonjyg` | Map, Barn and shop looked at in a browser at phone size. Unit tests talk to all 30 people before and after the repairs. No migration |
| 37 | When the farm page breaks. A fault anywhere on it, or a page left open across a release, showed the app's bare white error page with no way back. It now shows the farm's own screen, says the farm is saved, and offers to open it again or reload (`app/(lobby)/games/stackacres/error.tsx`). Also: the kitchen lists what you can cook first, a talking neighbour's name shows on short cards, gifts say you give one, and the town's current order is listed first | #992, #993, this PR | Built, unit tested and tried in a phone-size browser by forcing both kinds of fault |
| 38 | Building a coop, played through. Build & arrange sold an 8,000 Gold "Greenhouse" and a 6,000 Gold "Barn" that did nothing and shared their names with the real ones from the Workshop. They are no longer sold, the Gold fence is sold only on the Far Field, and the pen and doghouse say they are for looks. Homestead buildings go on open grass the farm owns, not on the yard, the path or the dock. The coop's footprint covers its bucket and woodpile, which used to hide the fence it needs. On the Far Field the preview had cleared and uncleared brush the wrong way round. The view moves to keep a building being placed in sight. The Bag offers fence, sprinklers and paths only on the Homestead. Speech bubbles in town no longer cover each other | #998 | Built, unit tested, browser tested, and played at phone size from an empty farm to a hen in its coop. Not tried on a real phone |
| 39 | Sheep and the Workshop, played through. The 18,000 Gold barn gives room for two more of each animal, but Ray's Shop never counted it and refused the extra ones; the shop and the server now share one rule. It is called the Bigger Barn, so it is not mistaken for the barn on the farm, and its card says what it does. An animal that runs off in the night leaves a question mark on its spot, and Ray says which one went and how to get it back. Rented animals say goodbye when they go back. The Workshop lists Fleeces and Corn, and shows the Loom without opening "More machines" | #998 | Built, unit tested and played at phone size: rent, place, feed, wander off, fence in, shear, weave |
| 40 | Land, hunting and "no". A tap the farm refused only knocked, with the reason thrown away; about 40 buttons now say it where you tapped, or as a notice. The acre on offer is outlined on the map, and the offer says upkeep is charged on each day you play. Hunting puts away the bar for placing animals, which hid the bow; it says what gave you away when they run, and sends you to Ray in the Barn for a bow. A cook gets longer to read a kind of round the first time. The dog button shows its price and hides while an animal waits for its spot | #998 | Built, unit tested, browser tested (Far Field, herd) and played at phone size |
| 41 | The Greenhouse could not be raised by anyone. It is offered in the Workshop, which became a room you walk into, but a spot could only be picked out in the yard, so "Choose a spot" never lit up. It now walks you out with the Greenhouse ready to place. A building held over ground it cannot stand on turns red. The kitchen says each thing once and where to get what is not a crop; drawn icons keep the size they were given; the watering cans show a can; the Iron Shovel says what it does | #998 | Built, unit tested, browser tested (Workshop to yard) and played at phone size. The final build was not played: 12 Cloth and 20 Flour take hours to make |
| 42 | Six of the twelve dishes the kitchen cooks (Biscuits, Pot Pie, Coleslaw and the three fish dishes) could never be eaten. Now they can. The kitchen puts what you can cook and eat first, and appliances still to buy last. The restaurant fridge fits a small phone, its card stops asking for a cook once you take the kitchen, and the buttons in every placing bar line up. Ray counts down the fence a coop still needs, and his feed card says its price once | #998 | Built, unit tested, migration applied, and played at 667 by 375: a restaurant lunch, home cooking, and a hen from coop to eggs |
| 43 | A building could go up over a tree still standing on a bought acre, sealing the tree inside where nobody could chop it. Beds already refused. Now both maps refuse buildings there and say to clear it first. The bag's close key has a thumb-sized touch area, and the farm menu shows a feed bucket and a watering can | #998 | Built, unit tested, and played at 667 by 375 |
| 44 | Shop counters only opened from one short piece. Tapping most of the counter at the Sale Barn, Grain Elevator, General Store or Post Office did nothing. The whole counter opens the shop now, with a test. The hunting card fits a small sideways phone with nothing hidden, and the "Keep your farm one tap away" banner matches the game, stays off the clock, and waits out a hunt or a fish on the line | #998 | Built, unit tested, and played at 667 by 375. No clean kill was landed by hand: two shots hit badly and the rest missed |
| 45 | What a first sheep or cow opens at Ray's, and the journal steps and visitors that go with it, closed again when a rental ended or an old animal rested. It stays open now, and the label and price say renting counts. The plus and minus keys in Ray's shop answer across their whole side. No live farm had a sheep or cow yet, so nothing needed repairing | #998 | Built and unit tested. The rented sheep was played from Ray to six fleeces |
| 46 | The fishing book follows the account. A player's best fish of each kind, tags, derby best and lobster pots were kept only in the browser, so a new phone began with an empty book and trophy room. A copy is now kept with the farm (`homestead_fishing_book`, `/api/stackacres/fishing-book`). Two devices' books are joined, never replaced, so nothing either one earned is lost. A derby under way stays on the device fishing it | this PR, migration `20261228124658` applied | Built and unit tested. Caught a fish in a phone-size browser, wiped the browser's copy, reloaded, and the catch came back from the account |
| 47 | Prices were misread. The pixel font draws 2 and 5 almost like 8, so a 20,000 Gold dog looked like 80,000. Numbers and signs now use the game's rounded font, letters keep the pixel look. On the Far Field a coop could be built through the wooden shelter, and the game's own first suggested spot did that or landed on the farmer. Buildings now stay off standing structures, and the first spot offered always works. The Far Field tag, hunting card, calendar and restaurant order strip use the wooden frame. In the restaurant, a tap made the instant a round opened counted as a miss; it is ignored now. | `claude/practical-heisenberg-gonjyg` | Played at 667 by 375 |
| 48 | A softer first town order. A farm that had never delivered could be asked for sixteen Bluegill or a rare Catfish, because the Supply Board takes no starter crops and drew any size at random. A farm's first order is now the smallest size of something within easy reach: a crop in the barn the town takes, else one it can grow, else the commonest fish, which for a new farm is 4 Bluegill. A pass brings something else small. Sizes and pay are unchanged (`drawFirstContract`) | this PR | Built and unit tested, including through the service on fresh farms |
| 49 | The Supply Board says when today's pass is spent. After a pass the button still read "Pass on this one" and only a tap got the refusal. It now reads "Passed once today. Pass again tomorrow." and is switched off, for the order the pass brought in, through a reload. The server still decides | this PR | Built, unit tested and tried by hand on a small phone screen |
| 50 | The Supply Board says where an order's goods come from. A new farm asked for 4 Bluegill was not told fishing exists. A short order now reads "Need 4 more Bluegill. Fish off the dock at the Homestead lake.", with a line for every good the town asks for (`whereToGet`) | this PR | Built, unit tested and seen by hand on a small phone screen |
| 51 | Placing things, step 1 of 3. A row of tiles (cobblestone, dirt, red clay, sand, planks, flagstone, herringbone, decking) with a green, amber or red square showing what a tap will do. The new tiles are free until Kayo prices them. Cobblestone still takes 1 Stone. Single cobblestone pieces used to draw as a corner; fixed. Next: moving furniture in the house, then decor trees and yard pieces | `feat/stackacres-place-items` | Built, unit tested and played with a mouse and with emulated touch. Migration `20261229042338` applied. Not tried on a real phone |
| 52 | Placing things, step 2 of 3. Every piece in the player's house can be moved, stored or added from an Arrange button, and "Clear room" puts the lot in storage. New pieces are free until Kayo prices them. The bed, stove and mirror work wherever they stand, and the fire, lamps and steam move with their furniture | `feat/stackacres-house-furniture` | Built, unit tested and played in a browser at phone and PC size. Migration `20261229224843` applied. Not tried on a real phone |
| 53 | Placing things, step 3 of 3. 56 trees and yard pieces in Build & arrange, under Trees, Farm yard and Comforts: fruit trees, benches, lamp posts, a fountain and more. After ✓ the next one is in hand, so a row goes quickly. They stand on open Homestead ground or on a path, move and store like buildings, and one farm holds 240. Lamps and fires glow at night. Tall buildings now fade when the farmer is behind them, as trees do. The pieces are free and for looks only until Kayo prices them. Fences and hedges are not included | `feat/stackacres-yard-decor` | Built, unit tested and played in a browser at phone and PC size. Migration `20261229232618` is applied to production. Not tried on a real phone |
| 54 | Controls on every device. Phone: the farmer stops when a screen covers him, a second thumb works the keys, big rooms draw large enough, the thumb stick can change side, follow the thumb and grow, a sheet lifts clear of the keyboard, the screen stays awake while playing, and a locked-upright phone can be turned from the rotate screen. PC (asked for by Kayo on 30 December): full screen, wheel and key zoom, and keys for the kit, map and farm menu. A controller plays the whole farm, menus included. Keyboard focus stays in an open menu. [Every control](stackacres-controls.md), [audit](stackacres-mobile-audit.md), [checks](stackacres-mobile-regression.md) and [device checklist](stackacres-physical-device-checklist.md) | `claude/quirky-maxwell-nxuqrn` · #1058 | Ready for review. Tested in emulated Chromium with pretend touch, keyboard and controller. No physical phone, controller, Safari or Firefox |

Keep invitations and public release separate from the playtest.

## Livestock and hunting, asked for on 27 December

Kayo asked for big upgrades to both, so they are an exception to the no new gameplay rule. The first two change no database, price or yield, so either can go out before or after the playtest. All three have merged. What comes after them is in the [roadmap](stackacres-living-world-roadmap.md).

| Work | Branch | State |
|---|---|---|
| Animals that behave like animals, and rounding them up on foot. [Design](stackacres-livestock-design.md) | #964 | Merged, waiting for Kayo to play it |
| The hunt as a full mini game: trail, stalk, shot and score. [Design](stackacres-hunting-design.md) | #965 | Merged, waiting for Kayo to play it |
| Animals that look right. Resting ones were drawn with their legs cut off, so they seemed to sink into the ground: they now have a lying down pose and kneel on the way. A herd at the bell, or a band running off in the woods, walked through itself and turned on the spot many times a second: every animal now keeps to its own ground (`body-room.ts`), goes round or waits, and turns once it means to. Dogs and cats have a shadow, like everybody else. In a test herd of 16 at the bell, turns fell from 735 to 19 in 12 seconds. No price, yield or save changes | this PR | Unit tested, and filmed frame by frame at the bell, resting, breeding and in the woods. Kayo has not played it |
| The hunt again: a bow and a rifle that have to be bought, a scope, eleven animals, hits tested against the drawing, no prompts over the game. [Design](stackacres-hunting-design.md) | `feat/stackacres-hunt-organic` | Built. Played start to finish in a phone-size browser with touches and on desktop with mouse and keyboard. Not on a real phone. Migration applied |
| Names, life spans, breeding seasons and bloodlines. [Design](stackacres-bloodlines-design.md) | #966 | Merged. Its migration, `20261227173828`, is applied. Kayo chose that old animals rest and pairing costs 40% of buying |
| [Depth sprint 5](stackacres-depth.md#5-animals-and-hunting--test-whether-the-world-is-readable) · A named stray and a hunt | `codex/acres-field-signs` | Pip’s return and care streak survived reopening. The shot result explains late arrivals. Checked locally. Independent play and a real phone still needed. |
| [Sprint 5 follow-up](stackacres-depth.md#leaving-a-hunt-after-firing) · Keep fired shots and limit Leave to the right hunt | `codex/acres-hunt-exit` | Leave and Escape now settle released shots. Verified retries, delayed exits and practice on the local server. |
| [Hunting](stackacres-hunting-design.md#after-the-shot) · Read the animal and wind, rewind each shot, retry for free and keep a field journal | #1034 · `codex/hunt-depth` | Stalk, shot, journal and server tests pass. Checked isolated Chromium at 667 × 375, 360 × 680 and 1280 × 720, including touch, both shots, retry and reopening. Journal also checked at 320 × 568. Unaided play on a real phone still to check. |
| [Hunting follow-up](stackacres-hunting-design.md#from-the-trail-to-the-shot) · Carry the animal’s movement and wind through the stalk, whistle once, review the timing or retry a missed opportunity | `codex/hunt-whistle` | Tested all 11 species, server replay and tag handling. Checked the isolated scene in Chromium at 568 × 320, 667 × 375, 360 × 680 and 1280 × 720. Physical phone and full farm playthrough still open. |

## Homecoming · art/acres-homecoming-sound

The playback check is to-do item 1.

- [x] Add the 59-second opening with an original score, coach sounds and footsteps. The saved farmer rides into the valley, steps off the coach, and meets Granddaddy Ray. The stop bell returns in the porch chimes. The soundtrack drives the camera and sprite animation. Each empty slot opens the farmer creator before the movie, even if the account already has a look. Appearance remains shared across slots.

### Picture and title passes

The 640 × 360 film canvas sits over the running Homestead. `homesteadShot` moves from the water to the house, holds for the bus, follows the two walkers and pulls back for the title. `arrival-coach.ts` draws the coach and `arrival-film.ts` draws the cast at 2×. `stackacres-intro.tsx` displays Ray’s speech and releases the camera when the movie closes.

### Sound and picture checks

The audio clock selects one of 1,418 frames at 24 fps. The contact frames in `lib/stackacres/arrival-timing.ts` correspond to the impacts in `arrival-seasons.mp3`. At 48 kHz the sample offset is the frame number multiplied by 2,000. If the walk cycles or the edit change, check the contact frames against the boot poses and retime the sound with them.

- At 11.50 and 12.125 seconds the boots land on metal. At 12.75 and 13.375 seconds they land on gravel.
- The next walk starts with a gravel contact at 21.75 seconds. Ray joins at 22.5. Ray’s second line starts as they walk. The last footfall starts at 25.25 seconds.
- Ray talks from 19.2 to 48 seconds. The theme’s 169-frame phrase from 30.76 seconds plays twice more under him, quieter, and everything after it moves by `TALK_SECONDS`.

## Townspeople who know you · `claude/lucid-rubin-af696e`

No points, prices or rewards changed.

- Friends greet you as friends, from points they already have, also on a new phone. Each of the eighteen answers a gift in their own words.
- The fifteen people who take no gifts each have a small matter in their life that moves on as you drop by, and ask your advice about it. They are on the People page too.
- What people have said to you follows the account to another device (`homestead_talk_memory`). Apply `20261230220900_stackacres_talk_memory.sql`; without it each device keeps its own memory.
- Cora, Hank, Iris and Gus can hold a conversation. Everyone answers at night.
- Thanks, repairs and businesses are mentioned only when the save shows them.
- The gift card's × works, and one person no longer talks from two cards.
- They remember your first gift and the last one they loved. All eighteen each have a four-scene story.
- The whole town gathers in the square on the last day of each season. A new gathering is one entry in `lib/stackacres/gatherings.ts` and a line per person.
- The farm menu has a People page. People ask after the farm's animals by name. Umar reads the town's book.
- **First contact on the People page · `codex/dec31-people`**. Show story progress only when a chapter is waiting or has been heard. Skip the story hint on saves without story records. Neighbour cards count days spent talking, since several conversations can happen on the same day. Unit tests cover gifts and story states. Long names wrap beside the friendship level, checked along with keyboard focus in Chromium at 568 × 320.
- A friend from town walks out to the farm gate on some days. Marlowe and the Market's speaker greet the owner as the owner.
- **Needs a migration**, `*_stackacres_townspeople_remember.sql`. It only adds columns, and code and database work in either order: without it nobody has a story or remembers a gift.
- People squeezed together no longer spin on the spot. The crowd test watches for it.

Inventory, measurements and what is left: [the audit](stackacres-npc-audit.md). The plan it followed, with what is built marked in each section: [the living community plan](stackacres-living-community-expansion.md).

**Story save recovery · `codex/acres-wrap-friendship`**. A pending save pauses that neighbour’s story. If the farm refuses it, Elsie and Vince can repeat the chapter without a reload. Unit tests cover both. Local Chromium verified a refused chapter and retry after a 429.

**Friendship follow-up · `codex/acres-wrap-friendship`**. Late replies leave another neighbour’s card open. A stale day cannot spend another gift or advance a chapter. Tested a midnight retry and reopening Farm 2. Migration `20261231004036_stackacres_friendship_days.sql` follows the production-recorded townspeople and talk-memory migrations and also records a first gift after legacy greetings. Verified on disposable PostgreSQL, then applied and checked on production.

**Familiar greetings · `codex/dec31-greetings`**. All 18 friends use their existing friendship greetings after 4 to 95 farm days away. The special welcome home still starts at 96 days. Unit tests cover both friendship levels, separate players, reloading talk memory and a new acquaintance.

**Umar’s shelter round · `codex/dec31-routines`**. From the second shelter repair on, Umar keeps his watering can on the way to the beds or allotments and brings a crate to the shelter at midday. His evening walk stays empty-handed. Checked both walks and arrivals in local Chromium.

Adding someone to town: give them a file in `lib/stackacres/talk/people`. A test fails for anyone who keeps a routine and has nothing to say.

## Cleanup for the next engineer · claude/peaceful-archimedes-v4xxuw

The 7,500-line server file is now 22 modules by feature in `lib/server/stackacres/`, moved by a script with no logic changed. The 2,800-line store file is 11 modules by table in `lib/server/stackacres-tables/` the same way, and Ray's Shop, Cora's seed stall and the response types came out of the farm screen, and so did the action sender, field work and the fishing catch as hooks; the farm screen went from 5,260 to 3,270 lines. Every store keeps its in-memory table through one helper, give-backs that fail are logged, and the actions route names its repeated rules once. A purchase whose change failed and could not be read back was refunded; the Gold now stays spent, as the rule says. Failures in the save-slot routes, the key sweep and the herd book are logged. Leaving an area mid-cast no longer leaves the float's animation running. Removed, at Kayo's call: the Lucky Poker Dice, which could be found but never used; the hidden spots, which no map had; and the travelers' quest storyline (Beara's two quests, her keepsake and the visitors list in the journal), so Beara is now an ordinary neighbour who is always about. Wheat plots and the four retired machines (Fermenting Vat, Preserves Cellar, Farm Kitchen, Smelter) went too, after a check that no live farm holds one. Also removed: bed moving, which lost its control with the old renderer; 38 images nothing loads; an always-on Market flag; duplicate sheet, Escape and map-callback code. New [architecture guide](stackacres-architecture.md); two documents about the deleted isometric farm are gone and five stale plans say what shipped. Branch pushes no longer use a Vercel build (`vercel.json`).

Types, lint, 5,000 unit tests, a build and `pnpm test:acres:integrity` pass. Not played by hand. No migration.

## Speed, measured · claude/peaceful-archimedes-v4xxuw

Measured first, with the opt-in probe `tests/e2e/stackacres-perf-probe.spec.ts` and the live database's own statistics; `docs/stackacres-architecture.md` ("Making it faster") says how to repeat it. One real hotspot was found and fixed: butterflies with no meadow near the view rescanned every meadow tile on every frame. The database had nothing slow, so the server is unchanged.

The city and the Far Field were measured the same way. Off-screen scenery is now skipped on the Far Field too, the check is cheaper, and it no longer skips tree crowns that are still in view (a bug on main: crowns are anchored at the trunk). Standing still, the city's load fell about a third and the Far Field's about a quarter. The new town square (#1025) was measured read-only and not touched; it shares this code and gets the same fixes when both are on main.

A read-only security review of the farm's server (2026-12-29) found no way into another player's farm, no double spend and no database object open to the browser. One gap was patched: a suspended account could still open and delete farm saves, and opening one pays what the farm is owed. Kayo then had the fishing one closed: asking what is on the line was free, so a script could ask until a rare fish showed and land only that. The cast's energy is now taken when the fish is shown, once per cast, and the landing is held to the cast that was paid for (`docs/stackacres-fishing.md`). A fish that gets away has cost its cast. The hunt was then studied end to end and left as it is. It takes the stalk score from the browser, and that cannot be checked: a stalk is every frame of a walk against dice thrown in the browser, and a bound by time buys nothing, because a band may honestly stand 62 px away at the start. The shot can also be worked out by a program, since the browser holds the seed it is drawn from. Neither pays more than a perfect hunter earns, because each hunt costs 10 energy and big game a tag. One gap was real and Kayo had it closed: a browser could see its shot go wrong, not report it, and start again at once with its tag. Leaving a trail, or starting one over a trail still open, now quiets the woods for a minute as a miss does. An honest hunter feels that when the animals get away. An unreported foul still keeps its tag, because the server cannot tell it from a hunt that was left. One finding still waits for Kayo: the six paid kitchen orders a day are counted per farm, so a new farm starts at nought.

Left alone on purpose: the four unused tables (story, museum, wheat plots, vat manifests). Dropping them would save about 0.4 ms of a 5 ms read, and `record_stackacres_payout` still names the vat table, so it is not worth touching a payments function for.

Types, lint, unit tests and 25 browser specs pass (16 of them city, Far Field and map). Not played by hand. No migration.

## Own site at `farm.stackchips.app` · claude/stackacres-own-site

StackAcres opens as its own site on the same server, database and domain, with its own title, icon, link preview,
search listing and sign-in. An existing player keeps their farm there. Built and tested on a local server. Off until
the address is added in Vercel: see [the switch-on steps](stackacres-own-site.md).

## Performance · `perf/stackacres-engine-optimization`

- The Homestead no longer draws scenery that is off screen: 1,875 objects a frame down to 331. Character sheets
  are packed, the water's reflections have a picture the size of the reflections, and the city holds about 170 MB
  of pictures where it held 484. The water masks and the buildings sheet are stored at the size they need.
- Leaving for the home screen no longer leaves the old map, its pictures and its WebGL context alive. Each return
  used to add another whole game.
- Nothing about rules, saves, routes or the database changed. Every number is from the dev build on a machine with
  no graphics card. **Nothing has been checked on a phone**: the list of what to try is in
  [the audit](stackacres-performance-audit.md), and how to measure is in
  [Measuring StackAcres](stackacres-performance-benchmarks.md).
- Walking no longer re-renders the farm screen on every square, only when the Use key would do something else.
- A returning player's browser no longer re-checks the map's art with the server: each file is asked for by a
  hash of itself and kept. Off in dev. **After the first deploy, check it on the live site**; the command is in
  the audit's Network section.
- After regenerating art, run the three scripts `art/stackacres-td/PIPELINE.md` names (`trim_characters.py`,
  `shrink_water_masks.py`, `repack_atlases.py`) or their tests fail.
- After changing how the map is mounted or torn down, run
  `STACKACRES_BROWSER=1 pnpm exec playwright test stackacres-leaving-frees-the-map --trace off`.

## Browser cookie notice · `codex/acres-cookie-notice`

- Explain the sign-in and session cookies and link the Privacy Policy on the StackAcres site and the StackAcres page inside StackChips.
- Place the disclosure alongside the browser entry controls and legal links. The disclosure is optional to dismiss.

## Before an app store release

Not needed for the web launch. Check landscape, background and resume on a physical device. Native purchases stay hidden. See [native release checks](native-app-launch-readiness.md).

## Visual polish · `claude/upbeat-carson-04hs6k`

Cosmetic only: no rules, prices or saves change.

- [x] Windows glow in the shape of their glass at night, with light on the ground; the floating yard glow is gone.
- [x] Rain looks and sounds like rain: no sun shafts, lamps on, fliers gone, splashes, drips.
- [x] Warmer sunset, fainter midday shafts, reduced motion honoured by particle bursts.
- [x] Rooms are lamplit at night instead of blue. Buildings set down in front of a light hide it.
- [x] The map shows the forecast the game already makes: storms, snow that settles, frost, heatwaves and the four
  seasons (`lib/stackacres-td/sky.ts`). Weather turns over six seconds; a game day is 15 real minutes.
- [x] The town lights up window by window at dusk and its houses go to bed.
- [x] [Visual audit](stackacres-visual-audit.md), [art direction](stackacres-art-direction.md) and [audio audit](stackacres-audio-audit.md).
- [ ] Play it by hand on a phone, with sound on. Nothing was listened to or run on a device.

## Open pull requests

| PR | What | Next step |
|---|---|---|
| This PR, `claude/farm-solid-people` | Nobody walks through anybody. Townspeople give each other and the farmer room and wait or step round (`elbow-room.ts`), the farmer goes round people, pets and cars and can always squeeze by (`walk-round.ts`), the town's cars and the Supply Truck stop for whoever is in front (`town-car.ts`, `supply-truck.ts`), and the cat and dog need room for their whole body (`pet-ground.ts`). In a simulated town from 11:30 to 14:30, overlaps fell from 48 seconds to 5. No price, yield or save changes | Unit tested, and filmed frame by frame in town and by the well at phone and desktop sizes. Waiting for Kayo |
| `claude/dec31-2` | A refused animal placement that answers late no longer reopens the Herd bar after Done, or takes the hand back from an animal picked up since. A dog in hand is put away on leaving the Homestead; a tap on the Far Field used to spend 20,000 Gold on one set down back home. A refused Settle says why. An animal lifted and set down quickly no longer ends up off the map when the lift is slow to save, tapping a dog in hand puts it back, and the gate between the farm maps ends a round-up. No price, count or movement change | Browser tested at 844 by 390 and 568 by 320 |
| Cleanup | [Repository cleanup and the engineer's guide](#cleanup-for-the-next-engineer--claudepeaceful-archimedes-v4xxuw) | Open, not merged. Waiting for Kayo |

## Proposed art edits, not scheduled

- A small amber leaf as a visual cue before the opening, checked for contrast at phone size. Not started, and it needs a new drawing: the title picture it was to come from had no leaf in it and has been removed, since the game never showed it.

The other three edits on this list (seed pouch, shed trim and Ray's portrait) shipped in #961.

## Social kitchen gate · feat/stackacres-restaurant-manager

- [x] Introduce Marlowe, the restaurant manager, when the player enters the kitchen.
- [x] Require manager check-in before taking a prep, cook or plate station, serving an order, or receiving automatic shift attendance.
- [ ] Manually play the manager conversation and cooking loop on desktop and phone; tune dialogue after the first video pass.

## Restaurant service · #1035 · feat/restaurant-service

- Kayo requested deeper restaurant play on 29 December. [Delixia’s order service](https://github.com/TriForMine/Delixia/blob/053256f/src/server/services/OrderService.ts) provided a reference for timed tickets and seat reservations. The dining room uses StackAcres’ own crowd routing.
- Guests enter single file. Staff and customers route around one another, idle staff yield and cooks choose nearby free stations. Owners can tap a dish to prioritize it at the next matching station.
- Paid shifts rotate two six-dish menus. Chain the three stations, bank the plate or time the finishing touch, then deliver to the marked seat. Start the next ticket while the last guest eats.
- The chef’s book awards stars for delivery within 60 seconds, 65% average quality and 85% at the guest’s preferred station. Two consecutive deliveries with two or more stars reveal one plating clue. Mastering a dish reveals two. Personal records stay with the kitchen after collection and purchase.
- The server records reviews with the delivery in the existing shift data. Gold limits and the daily ticket cap stay the same.
- Second pass on #1035. Late taps cannot claim the wrong station. Submissions and cancellations from a previous round no longer affect a retry. Stars use the whole percentages shown on screen. The server also checks that there was time for the plating sequence and finish.
- Verified with a 16-seat floor and two servers, then two paid menus with simultaneous delivery attempts for all 12 dishes. Each delivery paid once and the chef’s book survived collection. Physical phones and live database persistence remain unchecked.

## Not in a pull request

- `feat/farm-journal`: uncommitted. Milestones shipped in #940 instead, so this looks replaced.
- `marketing/acres-beta-copy`: uncommitted Homestead yard changes and Facebook copy from 24 December. Not compared with the #929 facelift.

## Already on main, don't rebuild

- Saves and payments: each request hits the right farm, and failed sales and payouts can be finished (#928, #932, #937, #939).
- A reset waits for unpaid receipts, and queued farm actions finish before sleeping or leaving (#950).
- First growing and trading day checked on desktop and emulated touch (#950).
- Opening: each new farm starts with the farmer creator, then the bus arrival with Granddaddy Ray (#954).
- First morning: free access, home screen onboarding, Bread and Stew finish when the food is made (#927, #933, #936, #938).
- Guidance: the first loaf in the Wheat guide and fence placement at the coop (#952).
- Economy: carrot yield, bread per Flour, coop Straw and house rent. See [balance notes](stackacres-balance-2026-12-26.md) (#953).
- Controls and menu: mouse and keyboard, one farm menu, optional milestones, Settings (#940, #941, #943, #946).
- Native app preparation (#916, #920).
- Cleanup: shared browser test setup, unused code removed, no double charge for the cat (#947, #948).
- Repository cleanup: dead code, duplicate tests and comments removed, and materials or Gold returned when a save fails. (#967)
- Where the code lives: [the architecture guide](stackacres-architecture.md).
- Allowed exceptions to the no new gameplay rule: the [fishing overhaul](stackacres-fishing.md) (asked for by Kayo on 27 December), [regional agriculture](regional-agriculture.md) (#942), [kitchens](stackacres-kitchen-expansion.md) (#945, #949, #951) and placing and moving things (row 49, asked for by Kayo on 28 December).

## Professions explain themselves · `claude/confident-meitner-67qq5y`

Fishing, hunting, the bakery, the restaurant, home cooking and the owned businesses were played before and after. Results now say why, refused shots and expired orders are no longer silent, and item uses are read from the rules. Cooking well by hand at home now gives 5 or 10 energy, leaving a hunt quiets the woods for 20 seconds instead of 60, known bakes can be scooped in one tap, and the Lounge says what it served. No price, score, chance or unlock changed. [Audit](stackacres-profession-audit.md), [where goods go](stackacres-profession-connections.md), [tests for people](stackacres-profession-playtests.md). Waiting for Kayo: a go on a real phone.

## Bakery recipe bench and service movement · codex/bakery-gameplay

Requested gameplay exception to the launch freeze; baking only. [Research, behavior and economy](bakery-gameplay.md). Adds an ingredient assembly bench before pouring, slower bakery arrivals independent of café chair count, customer ordering waypoints, crowd-aware bakery movement, route failure recovery and protected ordering access. Cooking remains separate. Validation results are recorded in the pull request.

Follow-up on the same bakery branch: distinct bread/biscuit/cake/pie dough work with server scoring, seven cosmetic glazes, freely placed finishing touches, and recipe mastery with a saved best-bake portrait. These replace the earlier assumption that recipe selection and routing alone were enough. Prices and reward rates remain unchanged.

## The first thirty minutes · feat/stackacres-first-30-minutes

[Report, evidence and playtest plan](stackacres-first-30-minutes.md). No prices or tables changed. One gameplay exception, asked for by Kayo on 30 December: a new farm can sleep from noon once.

- [x] Ray's tag beside the Map button names the next step until the first loaf, and the gate signs and map lead to it, including to a player-built Workshop.
- [x] A double tap on Sell no longer sells the next item, the Supply Truck no longer holds the farmer at the west gate, and doormats work as doors.
- [x] The letter turns its pages, and the Workshop is first in the build list.
- [x] Iris marks the first sale, the tag offers the day's jobs while the Wheat grows, Ray speaks the morning after the first loaf, and the night summary names what was built.
- [x] A sign leads to the first weed, which was off the screen, and the tag only offers jobs the farm can do that day.
- [x] `codex/dec31-opening` · Digging before weeding used to put the tag and the checklist at odds. Ray’s tip and list now put planting first, then watering if needed. Weeding stays unticked until the farmer does it.
- [ ] Five first-time players on their own phones. Only emulated so far.
- [ ] For the map: rows 45 and 46, columns 16 to 35, look bare but refuse beds and buildings.

## Nightly Gold summary · `codex/dec31-recap`

- The sleep screen describes the day's tally on this device, which survives reopening the farm. When Gold went into builds, the net label makes clear that those costs are separate. The amounts stay unchanged.

## Agricultural defects, audit and expansion · `feat/stackacres-agricultural-depth`

Rented animals no longer breed or age, the herd stays inside fences, the Feed Silo runs when the player returns, three sowing problems are fixed and the barn sheet says why an animal can't eat. Approved on 2026-12-30 and built: name tags, a family tree, a visiting sire, a farm fair with ribbons, and a guard dog that learns. The sire and fair are Gold sinks and pay nothing.

- [x] Applied `20261230123311_stackacres_stud_fair_greenhouse.sql` to production on 2026-12-30, before the merge.
- [x] Kayo confirmed the sire at the buy price and the fair at 150 Gold (2026-12-30).
- [ ] Play it on a real phone.

Second batch, `feat/stackacres-agri-2`: the dog and herd no longer turn back and forth on a round-up, and a full pen says how to make room, with the existing extra place for sale on the animal's page. The seed picker shows how long each seed takes and warns of a bad season or bad weather, a crop hurt by weather says so, and Greenhouse beds count in days. Young animals keep by their mothers, nobody gets stuck inside another animal, and Ray's tip mentions a waiting young one and the pairing season. The Feed Silo reports what it fed and what is short, and Earl says when a seed runs out. Herds draw in at dusk and in the rain, and the Farm menu lists the beds first. Animal cards say when a pen is open, too big or crowded. The Greenhouse waters, collects and sows all its beds at once, and the farm fair shows its marks. No price, yield or timer changed.
Payment recovery · `codex/astra-night-herd` · If a sire visit, pairing or fair entry loses its reply and the herd book cannot confirm it, the server keeps the debit and asks the player to reload. A verified failure refunds once. In-memory tests cover lost replies, retries and competing purchases, including two visits for the same animal.

Follow-up · `codex/astra-night-herd` · Competing requests now claim the pairing or fair entry before spending Gold. Tested lost refusals, exact fees and a full legacy pen through the next generation. The memory store now admits one birth at a time per farm and lists each coat pair once per kind.

[Audit](stackacres-agricultural-audit.md), [simulation](stackacres-agricultural-simulation.md), [what was built](stackacres-agricultural-expansion.md).

## Integration review of the open pull requests · `claude/charming-turing-v52afj`

30 December. All ten open StackAcres pull requests were reviewed and tested together. Verdicts, findings and ready-made
patches are in the [integration review](stackacres-integration-review.md), the order in the
[release plan](stackacres-release-plan.md). Nothing was merged or deployed. Owner decisions are still open there, and the
review covers only the heads it lists.

Three fixes to `main` came out of it, each with a test: stopped music no longer starts when its download finishes,
deleting a farm clears its browser storage, and a fish landed before a failed read can't be landed again.

## Market desk when the till is full · `claude/dec31-6`

The Till tab's advice had no shut state: with a full till it still said to hire or stock, or that every shopper was served. It now says the shop is shut and to empty the till, or to order first when the produce islands are bare, because orders are paid from the till. The Stock tab says when the shop is shut, tells farm goods from the backroom, and shows the cost beside the till when an order is too dear. No rule, price or order change.

## Bakery dough corrections · claude/dec31-3

A dough stroke that works no mark now names the next one and what to do. A hit at a ring's edge no longer rounds outside it and costs score (about 1 dragged bread in 6 in a simulation). A second finger resting on the board no longer works marks or ends the stroke. A held key works one mark, and "Work next mark" stays in place when the marks run out, so an extra tap cannot finish the dough. When a station’s clock runs out, the bakery says which work was lost, what is kept and where to start again. Server scoring unchanged. Checked in Chromium touch emulation at 844 × 390 and 568 × 320; not on a physical phone.

## Wardrobe accidental taps and short phones · `claude/dec31-8`

- When another farm or screen saves first, the Looking-Glass drops the unsaved try-on and shows the confirmed clothes, as
  its message already said it did.
- A saved outfit offers "Try on", not "Wear". Clearing or replacing one takes two presses, and a double tap on any
  "Tap again" button, Buy included, no longer counts as both.
- At 568×320 the footer no longer covers the turn arrows or the picker, and picking a locked piece brings its price into view.

Regression: `tests/e2e/stackacres-wardrobe-dec31-claude-8.spec.ts`.

- [ ] Try it on a real phone.

## Trail sign hidden on phones · `fix/trail-sign-and-wardrobe-tests`

On a phone the clock covered the Deep Woods trail sign and a tap on it could open the forecast. The sign now stands further down the path, clear of the top bar and the Deep Woods pointer. The wardrobe browser tests use the names and controls of the LPC wardrobe.

Regression: `tests/e2e/stackacres-trail-sign.spec.ts`.

## Family tree shows who has left · `claude/dec31-1`

A relative no longer on the farm now reads "left the farm" in the family tree. An animal's page also tells this season's fair ribbon from earlier ones, says when the next fair is, uses an entrant's current name after a rename, and says how much Gold is missing. While a young one is on the way, the other parent's page says so instead of "has had young this year". Display only. Unit tested and checked at 844×390 and 568×320. Not on a real phone.

## Workshop: what is in the way · `claude/dec31-7`

A machine that is not built no longer counts your ingredients, so only its build price reads as short. A busy Feed Grinder names what it is making and its countdown starts right, even if the sheet has been open a while. A batch held down by the machine's limit says so, missing Corn says where to buy the seed, and the axe shows the Gold you hold. In the Workshop, the Supply Board and the Town Revival sheet, messages sit beside Done instead of over it. No rule or price changed. Checked in a phone-size browser at 844×390 and 568×320; not on a real phone.

**31 December, a slow hunt answer (`claude/dec31-5`).** Closing the shot review, or tapping Retry free, while it said Saving… lost the farm’s answer. It now arrives as one notice after the hunting screens close, and the gold chime waits for a confirmed harvest. A shot fired offline, throttled or cut off is kept and sent again while the tab is open, instead of being called lost, and a save whose details went missing no longer says Saving… for good. A new hunt waits until the last shot is settled or out of tries. Browser tested at 844 × 390 and 568 × 320 with a fixture answer. Not tried on a real phone.
