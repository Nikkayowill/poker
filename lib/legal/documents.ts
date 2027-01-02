export type LegalDocumentSlug =
  | "terms_of_service"
  | "privacy_policy"
  | "gold_disclosure"
  | "support_disclosure"
  | "app_disclaimer"
  | "stackacres_refund_policy";

export const LEGAL_DOCUMENT_SLUGS: readonly LegalDocumentSlug[] = [
  "terms_of_service",
  "privacy_policy",
  "gold_disclosure",
  "support_disclosure",
];

export interface LegalDocument {
  slug: LegalDocumentSlug;
  version: number;
  title: string;
  updated: string;
  body: string[];
  headings: Record<number, string>;
}

// Checkout consumes a flat paragraph list. Keep its summary and the public page in sync.
function sections(...groups: [heading: string, first: string, ...rest: string[]][]) {
  const body: string[] = [];
  const headings: Record<number, string> = {};
  for (const [heading, ...paragraphs] of groups) {
    headings[body.length] = heading;
    body.push(...paragraphs);
  }
  return { body, headings };
}

export const LEGAL_DOCUMENTS: Record<LegalDocumentSlug, LegalDocument> = {
  terms_of_service: {
    slug: "terms_of_service",
    version: 8,
    updated: "2027-01-01",
    title: "Terms of Service",
    ...sections(
      ["Who can play",
        "You must be at least 18, or the age of majority where you live if higher, to play StackChips, including StackAcres and StackDead. By playing, you confirm that you meet this requirement. Gold has no cash value and games pay no real-world prizes.",
        "These terms cover the StackChips website, mobile apps and the separate StackAcres site. The card games, duels and puzzles are free to play. Some games use Gold for entry or bets. You cannot redeem Gold or game results for money, cryptocurrency, goods or anything else of monetary value.",
      ],
      ["Accounts and fair play",
        "A guest profile depends on the session in your browser. Create an account to keep access across devices and to play other people for Gold. Your Gold balance, table history and cosmetics stay with your profile.",
        "Regular Texas Hold’em tables can include computer-controlled opponents. They play from the same shuffled deck with the same rules and betting limits, cannot see your cards and receive no special advantage. Guests play poker against software. Heads-Up, Sit & Go, Cribbage and player duels wait for human opponents.",
        "We may suspend or close a profile for cheating, collusion, abusing other players or trying to exchange Gold for real-world value. If we suspend or close your profile for breaking these terms, we do not owe a StackAcres refund unless the law requires one.",
      ],
      ["Purchases and support",
        "Where available, Gold packs add the stated amount to your profile. Voluntary support payments help run StackChips and grant no in-game benefits. Monthly support renews until cancelled. See the Gold Purchase Disclosure and Supporting StackChips for payment and cancellation details.",
        "The StackAcres private beta requires a verified account and individual approval from the game owner. When a purchase is offered, Stripe shows the price and currency before you pay. One payment unlocks the game for the registered profile that bought it, for as long as we offer StackAcres. You cannot share, sell or transfer that purchase to another profile.",
        "Purchases are unavailable in the native mobile apps. Use the same account to access a previously purchased farm. We may change, rebalance or expand the game. A purchase does not guarantee particular features, items or an amount of content.",
        "For a full StackAcres refund, ask within 14 days of purchase with under 2 hours of play. A refund or payment dispute removes the paid unlock. We restore it if the dispute closes in our favour or an inquiry closes without a chargeback. The StackAcres Refund Policy explains what happens to your saves and how to request a refund.",
      ],
      ["Resolving disputes",
        "Before either of us starts a court proceeding, you agree to first contact us at support@stackchips.app and describe the dispute. We will try in good faith to resolve it informally within 60 days.",
        "These Terms, and any dispute arising from them or from your use of StackChips, are governed by the laws of the Province of Nova Scotia and the federal laws of Canada applicable there, without regard to conflict-of-laws rules. Subject to the informal-resolution step above, you and StackChips agree that the courts of Nova Scotia have exclusive jurisdiction over any dispute that is not resolved informally, and you consent to that jurisdiction and venue.",
        "You and StackChips agree to bring any claim only in an individual capacity, not as a plaintiff or class member in any purported class, collective, or representative proceeding. If a court holds this individual-basis requirement unenforceable as to a particular claim, that claim, and only that claim, may proceed on a class or representative basis in the courts identified above, and every other part of these Terms remains in effect.",
      ],
      ["Changes to these terms",
        "We may update these terms as the games change. Continuing to play after a change takes effect means you accept the current version. We may ask you to review and accept an updated version.",
      ],
    ),
  },
  privacy_policy: {
    slug: "privacy_policy",
    version: 5,
    updated: "2027-01-01",
    title: "Privacy Policy",
    ...sections(
      ["What this policy covers",
        "StackChips operates from Nova Scotia, Canada. We use account, gameplay and technical information to run StackChips, StackAcres and StackDead, protect accounts and process payments. Other players can see some game information. We do not sell your personal information.",
        "This policy covers guests and registered players on our websites and in our mobile apps. Email support@stackchips.app to ask about your information, correct it or request deletion.",
      ],
      ["Your profile and game records",
        "When you play as a guest, we create a server-side profile and use a session cookie to recognise it. When you register, we use your email address or sign-in provider identifier to sign you in and help you recover access.",
        "We store your display name, avatar, Gold balance and transactions, cosmetics, rankings, achievements and game results. Completed poker hands can include actions, bets, payouts and private cards, even when those cards were never shown at the table. We use these records to run games, track progress and investigate problems.",
        "We keep friend requests, connections, blocks, invitations and notifications to support social play. For StackAcres beta requests, the game owner can review your display name, player ID and request time. We record the decision and check your account verification and approval when you play. In StackAcres we save farm and animal names, progress, choices, last-played times and playtime to reopen your saves and assess refund requests.",
      ],
      ["What other players can see",
        "Other players can see your display name, avatar, public results and rankings, and the actions you take in shared games. Recent opponents can see your shared duel record. Table invitations include your profile name and the table stakes. StackDead shares your chosen name and game actions with others in your room.",
        "Anyone with the image link can view an uploaded avatar. Choose a picture and display name you are comfortable sharing. A private poker card stays hidden from other players unless the game reveals it.",
      ],
      ["Cookies and device storage",
        "First-party cookies keep your session active and remember sign-in choices. We do not use cookies to track your browsing across unrelated sites. A persistent game session cookie can last up to one year. The StackChips and StackAcres sites can exchange a short-lived sign-in ticket so you can use the same profile on both. When the farm install guide is available, a cookie remembers if you opened or dismissed it.",
        "Browser storage holds settings, cached farm data and local game progress. StackDead scores and medals are saved on the device. Clearing site data can sign you out, erase local progress and cut off access to a guest profile. It does not delete server records. You can manage cookies and local data in your browser settings.",
      ],
      ["Notifications",
        "If you allow push notifications, we link a browser subscription, including its delivery address, keys and browser information, to your profile. Your browser’s push service delivers alerts such as friend requests, achievements, mission results and daily Gold reminders. They may appear on your lock screen. Turn them off in your browser’s site settings or the player menu.",
      ],
      ["Payments and support requests",
        "Stripe collects payment details and, for Gold purchases, a billing address to check availability. We receive payment identifiers, amounts, currency, billing region and payment, subscription, refund or dispute status. We use these to credit Gold, manage memberships, unlock StackAcres, resolve billing issues and keep required records. We do not store full card numbers.",
        "We record which versions of checkout documents your profile accepts. If you contact support or request account deletion, we use the details you provide to verify your account and handle the request.",
      ],
      ["Technical data and service providers",
        "We process IP addresses, browser and device information, request logs, errors and sampled page timings to deliver the service, limit abuse and diagnose failures.",
        "Vercel hosts the app. Supabase handles accounts, databases, image storage and live game updates. We use Stripe for payments, Sentry for error and performance reporting and, when enabled, Upstash to limit repeated requests using IP addresses or network ranges. When enabled, Cloudflare Turnstile checks browser and network signals to detect automated sign-ins. We also use your chosen sign-in and notification providers. These services may process information outside Canada. We do not share your information with them for their own marketing.",
      ],
      ["Retention, access and deletion",
        "We keep profile and game records while your profile is active. On request we delete or anonymise personal information, except records we must retain for legal, tax or accounting reasons, such as payment history.",
        "Sign in to request account deletion or email support@stackchips.app for access, corrections, deletion or privacy concerns. We may need to verify your identity. We review deletion requests manually. Deletion covers the whole account, including farm saves. Submitting a request does not cancel monthly support. We must resolve active subscriptions before completing deletion. Account deletion does not clear data kept only in your browser.",
        "Our baseline privacy practices follow Canada’s Personal Information Protection and Electronic Documents Act (PIPEDA). We honour additional rights that apply where you live.",
      ],
      ["Age and policy updates",
        "You must be at least 18 or the age of majority where you live, whichever is higher. We do not direct our games to children under 13 or knowingly collect their personal information. Contact us if you believe a child has provided information.",
        "We publish changes here and may ask you to review an updated version. Continuing to play after an update takes effect means you accept the current policy.",
      ],
    ),
  },
  gold_disclosure: {
    slug: "gold_disclosure",
    version: 2,
    updated: "2027-01-01",
    title: "Gold Purchase Disclosure",
    ...sections(
      ["What Gold buys",
        "Gold is an in-game currency with no cash value. Buying it is optional. You can earn it through play and rewards. You cannot withdraw it or sell, transfer or exchange it for cash, cryptocurrency, goods or prizes of monetary value.",
        "You can spend or lose Gold during play, including at poker tables, in duels and in puzzles with an entry stake. Buying Gold does not change the odds, guarantee a win or unlock paid access to StackAcres.",
      ],
      ["Price and availability",
        "A Gold pack is a one-time purchase. Check the amount of Gold, price and currency before paying. Stripe charges you at checkout. We do not store your card number.",
        "Gold purchases are unavailable to Washington State residents. If the billing address is in Washington State, we automatically request a refund through Stripe and do not credit the pack.",
      ],
      ["Refunds and disputes",
        "Purchases are final once Gold is credited, except where a refund is required by law. We can remove Gold tied to a refund or dispute. If the dispute closes in our favour or an inquiry closes without a chargeback, we restore the Gold removed for it.",
        "If you were charged and the Gold is missing, email support@stackchips.app with your profile name and purchase date. Leave out your card details.",
      ],
    ),
  },
  support_disclosure: {
    slug: "support_disclosure",
    version: 3,
    updated: "2027-01-01",
    title: "Supporting StackChips",
    ...sections(
      ["What your support does",
        "Support is optional. Your contribution helps cover running costs, including hosting. It has no effect on Gold, odds or matchmaking.",
        "One-time and monthly contributions are gifts. They grant no game items, competitive benefits or paid access to StackAcres.",
      ],
      ["Billing and cancellation",
        "Stripe shows the amount and currency before you pay. A one-time contribution is charged once. Monthly support renews automatically each month until you cancel. We do not store your card number.",
        "To cancel, open Support StackChips on the web using the profile you paid with. Choose Manage membership and complete cancellation in the Stripe portal. If you cannot access the profile or portal, email support@stackchips.app. Requesting account deletion does not cancel a subscription.",
        "Cancellation stops future renewals. Payments already made, including the current month, are final and non-refundable except where required by law.",
      ],
    ),
  },
  app_disclaimer: {
    slug: "app_disclaimer",
    version: 2,
    updated: "2027-01-01",
    title: "App Disclaimer",
    ...sections(
      ["Entertainment and game results",
        "StackChips, StackAcres and StackDead are for entertainment and general information. Simulated bets use virtual Gold. Game results carry no cash value. You are responsible for following the laws and age limits where you live.",
        "Our games and content do not provide financial, legal, medical, tax, investment, gaming or other professional advice. Using them does not create a professional-client relationship.",
      ],
      ["Availability and accuracy",
        "To the fullest extent permitted by law, we provide the games, content and features as is and as available. We cannot promise uninterrupted, secure, error-free or up-to-date service, availability at a particular time or a fix for every defect.",
        "Results, balances, rankings, puzzles, odds and descriptions may contain errors or change without notice. Keep access to your account and check that your game has saved before changing devices. Some progress is stored only in your browser.",
      ],
      ["Other services and limits of liability",
        "Third-party websites, hosting, monitoring and payment services have their own terms and privacy practices. Linking to or using them does not mean we endorse or guarantee their content or availability.",
        "To the fullest extent permitted by law, StackChips and its operators are not responsible for indirect, incidental, special, consequential, exemplary or punitive losses arising from using or being unable to use the app. Nothing here excludes or limits responsibility that cannot lawfully be excluded or limited.",
      ],
    ),
  },
  stackacres_refund_policy: {
    slug: "stackacres_refund_policy",
    version: 3,
    updated: "2027-01-01",
    title: "StackAcres Refund Policy",
    ...sections(
      ["When you qualify",
        "You can request a full refund within 14 days of buying StackAcres if you have played for under 2 hours. You do not need to give a reason. This policy covers the one-time StackAcres purchase only.",
        "We check recorded playtime when you contact us. The game reports playtime while open on your screen. A tab in the background does not send playtime updates.",
      ],
      ["How to request a refund",
        "Email support@stackchips.app from the address on your StackChips profile or include your profile name and purchase date. Leave out passwords and card details. We will reply within 3 business days.",
        "Approved refunds go through Stripe to the original payment method. Your bank determines when you see the credit, usually within 5 to 10 business days.",
      ],
      ["Access and saved farms",
        "A refund removes paid access for the purchasing profile. It does not delete your profile, Gold or farm saves. If you buy again on the same profile, you can reopen the saves you kept.",
        "Please contact us before asking your bank to reverse a payment. Opening a dispute removes paid access while the bank reviews it. We restore that access if the dispute closes in our favour or an inquiry closes without a chargeback. If the payment is reversed, the paid unlock stays removed.",
      ],
      ["Other circumstances",
        "After 14 days or once you reach 2 hours of play, we do not usually issue a refund. If the game did not work as described and you cannot play, email us so we can review the problem.",
        "We do not owe a refund if we suspend or close your profile for cheating, abuse or another violation of the Terms of Service, except where required by law. Nothing in this policy limits your consumer rights under applicable law.",
      ],
    ),
  },
};

export function currentVersion(slug: LegalDocumentSlug): number {
  return LEGAL_DOCUMENTS[slug].version;
}

export function legalDocumentPath(slug: LegalDocumentSlug): string {
  if (slug === "terms_of_service") return "/legal/terms";
  if (slug === "privacy_policy") return "/legal/privacy";
  if (slug === "gold_disclosure") return "/legal/gold-disclosure";
  if (slug === "support_disclosure") return "/legal/support";
  if (slug === "stackacres_refund_policy") return "/legal/stackacres-refunds";
  return "/legal/disclaimer";
}
