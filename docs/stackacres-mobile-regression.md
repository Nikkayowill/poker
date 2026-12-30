# StackAcres mobile regression checks

## Routine

`tests/e2e/stackacres-mobile.spec.ts`, Chromium, about a minute. It needs no account or database.

```sh
STACKACRES_BROWSER=1 pnpm exec playwright test stackacres-mobile --trace off
```

| Scenario | What fails it |
| --- | --- |
| Keys around the map at 568 × 320 and 844 × 390 | A key off screen, under 40 px or on top of another, sideways scroll, a menu that cannot be closed |
| Second finger while walking | The bag does not open, or one tap toggles twice |
| Map opened over a held stick | The farmer keeps walking |
| Phone turned under a held stick | He keeps walking, or the map comes back the wrong shape |
| Restaurant, gym and grocery at 568 × 320 | Fewer than 16 CSS px to a tile |

All four fail on `main` as it was at `83b1bc0` and pass with the fixes.

`lib/stackacres-td/camera.test.ts` covers the zoom rule without a browser.

## Wider pass

Adds 667 × 375, 852 × 393, 915 × 412, 932 × 430, 1024 × 768 and 1180 × 820 to the keys check. Run it after
changing the HUD or its CSS.

```sh
STACKACRES_BROWSER=1 MOBILE_MATRIX=1 pnpm exec playwright test stackacres-mobile --trace off
```

`stackacres-mobile` also checks that a late browser click cannot press a key twice, that Safari's pinch event is
stopped and that a list still scrolls under a finger. `stackacres-desktop-controls` covers wheel zoom and full screen: the key, F, the Settings row, staying on at the title and
ending on leaving the farm, and no key on a phone.

Related specs worth running after input changes: `stackacres-desktop-controls`, `stackacres-toolbelt-touch`,
`stackacres-game-feel`, `stackacres-fishing-cast`, `stackacres-hunt`.

## Writing more of these

- Use `.tap()`, not `.click()`. A mouse click switches the farm to its desktop layout.
- A second finger needs Chrome's `Input.dispatchTouchEvent`. Lift only that finger by naming it in `touchEnd`.
- A new farm opens the farmer creator, which covers the map until it is closed.
- Opening many farms quickly from one address hits the app's rate limit (429). Restart the practice server.
- A dev server that reloads in a loop with "HMR hash mismatch" has a stale cache. Stop it, delete `.next/dev`, restart.
- A new farm may show Ray's letter, which rightly blocks the keyboard until closed.
- Use `.sa-play-go` for Play: the site's bottom bar also has a "Play" button on small phones.
