# StackChips native app launch readiness

This is the working release checklist for the Capacitor iOS and Android apps. The web app and PWA remain available at `www.stackchips.app`.

## Current state

| Area | Repo state |
| --- | --- |
| Native wrapper | Capacitor iOS and Android projects exist with app id `app.stackchips.mobile`. |
| Web runtime | Capacitor points to `https://www.stackchips.app`. The app needs a network connection and uses the deployed Next.js routes and middleware. |
| StackAcres orientation | Native gameplay requests landscape and unlocks on exit through `@capacitor/screen-orientation`. The rotate prompt remains for unsupported browser contexts. |
| Background saves | Native app background and web document hidden events flush queued tool and sow actions. |
| Native plugin sync | `npx cap sync` completed for iOS and Android after adding the orientation plugin. |
| Release versions | iOS is `1.0` build `1`. Android is `1.0` version code `1`. Increment these for each store release. |
| Builds | [Hosted build 50707680317](https://github.com/Nikkayowill/poker/actions/runs/50707680317) produced a debug APK, unsigned AAB and unsigned iOS archive at eb8aa33c. Local Xcode and adb are absent. |

## First release candidate

The shell loads production. Changes on the release branch become visible to installed apps only after web deployment. Rerun Native builds from Actions after native changes. The debug APK uses a temporary runner key. Keep it internal. Each release package needs a distribution signature before upload.

1. The linked StackChips database has migrations `20261220180000_account_deletion_requests.sql` and `20261220210000_store_account_processing.sql`. Assign an operator to review pending requests by `requested_at` in Supabase. Confirm the account, resolve subscriptions and legally required retention, revoke sessions, remove associated profile data and storage, and remove the Auth user last. That last step removes the queue row. Notify the player of completion. Verify the full process on a disposable account and publish a realistic processing time before launch.
2. Confirm the production Help and Privacy links reach `https://www.stackchips.app/legal/delete-account`. Supply this URL to Google Play after deployment. See [Apple account deletion](https://developer.apple.com/support/offering-account-deletion-in-your-app/) and [Google account deletion](https://support.google.com/googleplay/android-developer/answer/13327111).
3. Native entry uses email and guest access. Check that Google-only players can recover the same profile by email. Verify reset links on device. An external authentication session with a secure return to the app is needed to restore Google login. See [Google OAuth policy](https://developers.google.com/identity/protocols/oauth2/policies) and Apple guideline 4.8.
4. Native views gate Stripe controls for Gold, support and StackAcres. Review legal copy, paid access and existing subscriptions. Apple 3.1.3(b) can require the same items to be available through in-app purchase. Hiding checkout alone does not resolve this. See [Apple review guidelines](https://developer.apple.com/app-store/review/guidelines/) and [Google Payments](https://support.google.com/googleplay/android-developer/answer/9858738).
5. Triage [GitHub dependency alerts](https://github.com/Nikkayowill/poker/security/dependabot) against the production dependency graph. GitHub reported 5 critical and 89 high alerts on the default branch during the release push.

## Release handoff

- Run `node scripts/process-account-deletion.mjs` from an operator environment with NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. The default command lists pending UUIDs only. After confirming identity, subscription cancellation, retention, and contact arrangements, use `--confirm-erasure <queued-user-uuid>` for that one account. The procedure preserves ledger entries, detaches profile references and refuses unresolved live subscriptions. Storage or Auth errors leave the request queued for retry. Separately check session, game history, backups and third-party retention before telling a player deletion is complete.
- The recovery email must include both the existing browser link and `{{ .Token }}` for native players. See [Supabase email templates](https://supabase.com/docs/guides/auth/auth-email-templates). The default free provider refused custom templates. [Supabase limits default email delivery to team members](https://supabase.com/docs/guides/auth/auth-smtp). Configure custom SMTP and confirm delivery to a non-team address before public release. Keep NEXT_PUBLIC_NATIVE_RECOVERY_CODES unset until a custom mail provider or eligible plan is active, the template is updated, and a recovery email contains both elements. Then set the flag to 1 and rebuild. Until then Google users sign in through a browser, open Help, and select Set app password. Verify the same profile ID, Gold and farm after choosing a password.
- For Play Console, declare simulated gambling as a core feature. Select an adult target audience consistent with the Terms. Disclose profile names, uploaded avatars and social interactions. Answer the [IARC content questionnaire](https://support.google.com/googleplay/android-developer/answer/9859655) based on the entire app. The rating authority assigns regional ratings.
- For App Store Connect, select frequent simulated gambling because poker is continuously available. Do not treat the age checkbox as identity verification. Review [Apple’s regional ratings](https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions) before enabling territories.
- The app audit found eight moderate advisories and zero high or critical. The separate scanner workspace still reports three high findings from Zod 3.24.4 pinned by @vercel/sandbox 1.10.2. The scanner requires Sandbox 1.x. Revisit when the scanner supports the newer API. Default-branch Dependabot counts will differ until merge and rescan.

## Draft listing for both stores

**StackChips**
Social poker and farm games

Play Texas Hold’em with friends, tackle daily challenges, or take a break with puzzles. Players with StackAcres access can grow crops, gather resources and return to their farm across sessions. An internet connection is required. For adults 18 and older. Gold is virtual play currency with no cash value. There are no real-money prizes. Computer opponents may fill open poker seats.

**Reviewer notes**
Provide a dedicated email login with StackAcres enabled through each console’s private review fields. Sign in with email, open StackAcres from the lobby, enter the farm, use a tool and return to the lobby. Gameplay requests landscape on supported phones. Background and resume to check saved progress. The app connects to the live StackChips service. Account deletion is under Help and Privacy. Disclose simulated gambling in both age questionnaires and describe paid web entitlements accurately.

## Release gates

### 1. Pick the first distribution

- [ ] Choose a single public app name and store listing for StackChips.
- [ ] Keep the same package and bundle id, `app.stackchips.mobile`, unless the store accounts require a different permanent id.
- [ ] Keep the website/PWA available. Store builds are an additional install path.
- [ ] Decide whether first access is invite-only or public. Access rules in the web service continue to apply inside the native wrapper.

### 2. Create signing and store accounts

- [ ] Enroll in the Apple Developer Program and create the App Store Connect app record.
- [ ] Create the Google Play Console app record and complete developer identity verification.
- [ ] Select store signing teams and confirm the final app ids before the first public build.
- [ ] Prepare app icons, screenshots, age rating, support contact, privacy policy, and store descriptions.

### 3. Build and test both native apps

- [ ] On a Mac with Xcode, run `npx cap sync ios`, open the iOS project, sign it, then install a development build on a real iPhone and iPad.
- [ ] With Android Studio and the SDK, run `npx cap sync android`, sign a debug build, then install it on a real Android phone and tablet.
- [ ] Verify sign-in, session restoration, deep links, push behavior, purchases, and a full poker hand against production services.
- [ ] Verify StackAcres opens landscape, stays landscape during play where supported, and restores normal rotation when leaving the farm.
- [ ] Verify app backgrounding during rapid farm tool use, then reopen and confirm every queued action reached the server.
- [ ] Confirm the app behaves clearly during network loss and server downtime. The remote web runtime does not provide offline gameplay.
- [ ] Increment iOS `MARKETING_VERSION` and `CURRENT_PROJECT_VERSION`, plus Android `versionName` and `versionCode`, for the release build.

### 4. Resolve store review questions before submission

- [ ] Review Apple's minimum-functionality rule against the actual native build. Apple says an app should offer useful features and UI beyond a repackaged website. Native landscape behavior, save lifecycle handling, and app-specific integration are present, but acceptance cannot be promised.
- [ ] Review Google Play's webview and functionality rules against the same build and make sure StackChips owns or has permission to show the web service in the wrapper.
- [ ] Audit every digital goods and currency purchase path for each store's current billing rules. StackChips has web Stripe flows, so confirm what appears inside each native build before review.
- [ ] Confirm privacy disclosures match actual analytics, crash reporting, notifications, authentication, and purchase behavior.
- [ ] Provide reviewer access and clear steps for reaching the poker and StackAcres experiences.

Apple review guidance is at [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/). Google's current policy is at [Google Play Developer Program Policy](https://support.google.com/googleplay/android-developer/answer/18977446).

### 5. Submit and release

- [ ] Upload iOS builds through App Store Connect and use TestFlight before requesting public review.
- [ ] Upload an Android App Bundle through Play Console and use an internal or closed testing track first.
- [ ] Fix any device issues and review feedback, then submit the release for public distribution.
- [ ] Keep the website deployment compatible with the oldest app version still in use, since the Capacitor shells load the live website.

## Platform notes

- iOS website distribution outside the App Store is available only in eligible regions. Apple's current direct web distribution program is for authorized developers serving users in the EU and has separate notarization and domain requirements. See [Apple Web Distribution in the EU](https://developer.apple.com/support/web-distribution-eu/).
- Android can distribute signed APKs outside Google Play, with user installation prompts and developer verification requirements. Google documents this at [Android Developer Console verification](https://support.google.com/android-developer-console/answer/16561738).
- iPad orientation locking can require `UIRequiresFullScreen` in `Info.plist`, which disables multitasking. Android 16+ may ignore fixed orientation requests on large-screen devices at target SDK 36. Phone behavior should be verified on hardware.
- `docs/native-app-admob-setup.md` describes an older rewarded-ads setup. Ads were removed, so that document is not the current native release checklist.
