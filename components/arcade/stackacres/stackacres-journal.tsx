"use client";

import { INSTITUTION_IDS, INSTITUTION_LABELS, type CommunitySupply } from "@/lib/stackacres/institutions";
import { REVIVAL_MAX_STAGE, type RevivalStages } from "@/lib/stackacres/revival";
import { BookOpen, Check, MapPin, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import clsx from "clsx";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import { RAY_LESSONS, RAY_LESSON_BOOK, type RayStoryStep } from "@/lib/stackacres/ray-story";
import type { RayLead } from "@/lib/stackacres/ray-guide";
import type { FarmGoal } from "@/lib/stackacres/goal";
import type { FarmBoardLine } from "@/lib/stackacres/farm-board";
import type { JournalBus, JournalCue, JournalMarket, JournalStep, JournalView } from "@/lib/stackacres/journal";
import { influenceTier, townFavorLine } from "@/lib/stackacres/influence-tiers";
import { clockLabel } from "@/lib/stackacres/clock";
import { machineItemNoun } from "@/lib/stackacres/machine-items";
import { BUS_LEAVES_HOUR, TRUCK_WHERE } from "@/lib/stackacres/supply-bus";
import { rayPortrait, type RayMood } from "@/lib/stackacres/ray-portrait";
import { firstDaysNext, type FirstDaysState } from "@/lib/stackacres/first-days";
import type { Angler } from "@/lib/stackacres/fishing-trips";
import { StackAcresFishLog } from "./stackacres-fish-log";
import type { StackAcresInventory } from "@/lib/stackacres/inventory";
import { FarmItems } from "./resource-guide-sheet";
import { FirstDaysCard } from "./stackacres-first-days";
import { deliveryLabel } from "./supply-receipt";
import type { Neighbours, PersonRow } from "@/lib/stackacres/people-page";
import { StackAcresPeople } from "./stackacres-people";

const CUE_PORTRAIT: Record<JournalCue["kind"], RayMood> = {
  hungry: "sad",
  away: "sad",
  young: "surprised",
  pairing: "happy",
  fair: "happy",
  rest: "happy",
  collect: "happy",
  contract: "happy",
  bus: "surprised",
  "bus-soon": "neutral",
  ship: "happy",
  harvest: "happy",
  water: "tired",
  grow: "happy",
  sell: "happy",
  loaf: "happy",
  sow: "happy",
  seeds: "neutral",
  make: "happy",
  build: "happy",
  gather: "neutral",
  reach: "neutral",
  idle: "neutral",
};

function NowBlock({ cue, onFlour }: { cue: JournalCue; onFlour: () => void }) {
  return (
    <div className="sa-journal-now" data-cue={cue.kind}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a native pixel portrait, like the first-days card */}
      <img src={rayPortrait(CUE_PORTRAIT[cue.kind])} alt="" />
      <div>
        <p className="sa-journal-kicker">Ray’s tip{cue.kind === "loaf" && " · First loaf"}</p>
        <p className="sa-journal-now-line">&ldquo;{cue.line}&rdquo;</p>
        {cue.where && (
          <p className="sa-journal-where">
            <MapPin size={12} aria-hidden="true" /> {cue.where}
          </p>
        )}
        {cue.kind === "loaf" && (
          <button className="sa-flour-link" type="button" onClick={onFlour}>
            <BookOpen size={16} aria-hidden="true" /> Flour guide
          </button>
        )}
      </div>
    </div>
  );
}

function CommunityCard({ community }: { community: CommunitySupply }) {
  return (
    <section className="sa-journal-card sa-journal-market" aria-label="Community supply">
      <h3>Community supply</h3>
      {community.lastDelivery && <p className="sa-journal-market-count">Last delivery · {deliveryLabel(community.lastDelivery)}</p>}
      <p className="sa-journal-market-count">
        {community.shelter.toLocaleString()} to the {INSTITUTION_LABELS.shelter} · {community.grocery.toLocaleString()} to the {INSTITUTION_LABELS.grocery}
      </p>
      {community.shelter + community.grocery === 0 && (
        <p>Request an order at the Post Office counter or the sign on Country Road. Deliver it on the Supply Board to count goods toward repairs.</p>
      )}
    </section>
  );
}

function RevivalCard({ revival }: { revival: RevivalStages }) {
  return (
    <section className="sa-journal-card sa-journal-market" aria-label="Town Revival">
      <h3>Town Revival</h3>
      {INSTITUTION_IDS.map((id) => (
        <p key={id} className="sa-journal-market-count">
          {INSTITUTION_LABELS[id]}: stage {revival[id]} of {REVIVAL_MAX_STAGE}
        </p>
      ))}
    </section>
  );
}

function MarketRoad({ market }: { market: JournalMarket }) {
  return (
    <section className="sa-journal-card sa-journal-market" aria-label={market.title} data-market={market.kind}>
      <h3>{market.title}</h3>
      {market.kind === "road" && (
        <>
          <div
            className="sa-journal-market-bar"
            role="progressbar"
            aria-label="Gold saved toward the Market"
            aria-valuemin={0}
            aria-valuemax={market.target}
            aria-valuenow={Math.min(market.gold, market.target)}
          >
            <i style={{ width: `${Math.round(market.fill * 100)}%` }} />
          </div>
          <p className="sa-journal-market-count">
            {market.gold.toLocaleString()} / {market.target.toLocaleString()} Gold
          </p>
        </>
      )}
      {market.kind === "loan" && <p className="sa-journal-market-count">{market.target.toLocaleString()} Gold still owed</p>}
      <ul className="sa-journal-market-steps">
        {market.steps.map((step) => (
          <li key={step.text} className={step.done ? "is-done" : undefined}>
            <span aria-hidden="true">{step.done ? "✓" : "•"}</span> {step.text}
          </li>
        ))}
      </ul>
    </section>
  );
}

const SLOT_WHEN: Record<FarmBoardLine["slot"], string> = {
  easy: "Today",
  steady: "Today",
  long: "This week",
};

function rewardText(line: FarmBoardLine): string {
  return `${line.goldReward.toLocaleString()} Gold, ${line.influenceReward} Influence`;
}

function SupplyBusCard({ bus }: { bus: JournalBus }) {
  const { view, phase } = bus;
  const here = phase.kind === "here";
  const title = here
    ? view.full
      ? "The truck is full"
      : `The truck is here until ${clockLabel(BUS_LEAVES_HOUR)}`
    : phase.kind === "due"
      ? "The truck comes this morning"
      : phase.daysAway === 1
        ? "The truck comes tomorrow morning"
        : `The truck comes in ${phase.daysAway} days`;
  return (
    <div className={clsx("sa-journal-order", view.full && "is-done")} data-bus={phase.kind}>
      <span className="sa-journal-order-kicker">Town truck &middot; the town&rsquo;s order</span>
      <strong className="sa-journal-order-label">{title}</strong>
      <ul className="sa-journal-order-lines">
        {view.lines.map((line) => {
          const have = here ? line.loaded : Math.min(line.held, line.need);
          return (
            <li key={line.item} className={have >= line.need ? "is-met" : undefined}>
              {have >= line.need ? <Check size={11} aria-hidden="true" /> : null} {have} of {line.need} {machineItemNoun(line.item, line.need)}
              {here ? " loaded" : " ready"}
            </li>
          );
        })}
      </ul>
      {here && !view.full && (
        <span className="sa-journal-where">
          <MapPin size={12} aria-hidden="true" /> {TRUCK_WHERE}
        </span>
      )}
      {view.last && (
        <span className="sa-journal-board-pay">
          {view.last.status === "full"
            ? `The last one left full: ${view.last.paid.toLocaleString()} Gold`
            : view.bareShelves
              ? "The last one left short, so the Market looks bare. A full one pays more."
              : "The last one left short."}
        </span>
      )}
    </div>
  );
}

function BoardLines({
  lines,
  onClaim,
}: {
  lines: readonly FarmBoardLine[];
  onClaim: (code: string) => void;
}) {
  return (
    <ul className="sa-journal-board">
      {lines.map((line) => (
        <li key={line.code} className={line.claimed ? "is-done" : undefined}>
          <span className="sa-journal-tick" aria-hidden="true">
            {line.complete ? <Check size={12} /> : null}
          </span>
          <div>
            <span className="sa-journal-board-head">
              {line.label}
              {line.slot === "long" && <span className="sa-journal-board-when">{SLOT_WHEN[line.slot]}</span>}
            </span>
            <span className="sa-journal-board-pay">
              {line.claimed ? `Took ${line.goldReward.toLocaleString()} Gold` : `${line.progress} of ${line.target} \u00b7 ${rewardText(line)}`}
            </span>
            {line.claimable ? (
              <button type="button" className="sa-cta sa-journal-board-claim" onClick={() => onClaim(line.code)}>
                Take {line.goldReward.toLocaleString()} Gold
              </button>
            ) : (
              !line.claimed && (
                <span className="sa-journal-meter" aria-hidden="true">
                  <span style={{ width: `${(line.progress / line.target) * 100}%` }} />
                </span>
              )
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

function StepCosts({ step }: { step: JournalStep }) {
  return (
    <span className="sa-journal-costs">
      {step.lines.map((line) => (
        <span key={line.label} className={line.met ? "is-met" : undefined}>
          {line.met ? (
            <>
              <Check size={11} aria-hidden="true" /> {line.need.toLocaleString()} {line.label}
            </>
          ) : (
            `${line.have.toLocaleString()} / ${line.need.toLocaleString()} ${line.label}`
          )}
        </span>
      ))}
    </span>
  );
}

function StepLines({ step }: { step: JournalStep }) {
  return (
    <li className={step.built ? "is-built" : undefined}>
      <span className="sa-journal-step-head">
        {step.built && <Check size={12} aria-hidden="true" />} {step.name}
        {!step.built && <span className="sa-journal-place"> in the {step.place}</span>}
      </span>
      {!step.built && (
        <>
          <StepCosts step={step} />
          {step.lines
            .filter((line) => !line.met && line.source !== null)
            .map((line) => (
              <span key={`${line.label}-source`} className="sa-journal-source">
                {line.source}
              </span>
            ))}
        </>
      )}
      {step.opens && <span className="sa-journal-opens">{step.opens}</span>}
    </li>
  );
}

const MILESTONE_ART = ["crop-wheat", "crop-carrot", "crop-lettuce", "animal-cow"];

const TABS = [
  { id: "today", label: "Farm", icon: "items/animal-hen" },
  { id: "board", label: "Board", icon: "icons/coin" },
  { id: "items", label: "Items", icon: "mui/tool-bag" },
  { id: "fish", label: "Fish", icon: "../icons/fish-trout-32" },
  { id: "people", label: "People", icon: "mui/glyph-talk" },
  { id: "progress", label: "Progress", icon: "mui/glyph-read" },
  { id: "settings", label: "Settings", icon: null },
] as const;

type JournalTab = (typeof TABS)[number]["id"];

export function StackAcresJournalSheet({
  view,
  angler,
  people,
  readNeighbours,
  tools,
  inventory,
  settings,
  onClaimBoard,
  firstDays,
  goal,
  story, canWalk, onRest, onNextLesson, onPractice,
  lead,
  onReadLead,
  opensAt,
  onClose,
}: {
  goal: FarmGoal | null;
  story: RayStoryStep | null;
  canWalk: boolean;
  onRest: (paused: boolean) => void;
  onNextLesson?: () => void;
  onPractice?: () => void;
  lead: RayLead | null;
  onReadLead: () => void;
  opensAt: "today" | "people";
  view: JournalView;
  angler: Angler;
  people: readonly PersonRow[];
  readNeighbours: () => Neighbours;
  tools: ReactNode;
  inventory: StackAcresInventory;
  settings: ReactNode;
  onClaimBoard: (code: string) => void;
  firstDays: { state: FirstDaysState; onReadLetter: () => void; onHide: () => void; onShow: () => void };
  onClose: () => void;
}) {
  const { closeButtonRef, onBackdropMouseDown } = useModalDismiss(onClose);
  const [section, setSection] = useState<JournalTab | "flour">(opensAt);
  const tab = section === "flour" ? "items" : section;
  useEffect(() => {
    if (tab === "people" && lead && !firstDays.state.rayNews?.heard.includes(lead.id)) onReadLead();
  }, [tab, lead, firstDays.state.rayNews, onReadLead]);
  const itemsTab = useRef<HTMLButtonElement>(null);
  const boardTab = useRef<HTMLButtonElement>(null);
  const progressTab = useRef<HTMLButtonElement>(null);
  const tabRefs: Partial<Record<JournalTab, typeof itemsTab>> = { items: itemsTab, board: boardTab, progress: progressTab };
  const ready: Partial<Record<JournalTab, boolean>> = {
    today: view.waiting.some((row) => row.ready),
    board: view.board.some((line) => line.claimable),
    people: people.some((row) => row.story?.waiting),
  };
  return (
    <div className="profile-overlay sa-menu-overlay" role="presentation" onMouseDown={onBackdropMouseDown}>
      <section className="profile-modal htp-modal sa-journal-modal" role="dialog" aria-modal="true" aria-labelledby="sa-journal-title">
        <header className="profile-modal-header">
          <h2 id="sa-journal-title">Farm menu</h2>
          <div className="sa-menu-tools">{tools}</div>
          <button ref={closeButtonRef} className="modal-close" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </header>

        <div className="sa-journal">
          <div className="sa-journal-tabs" role="tablist" aria-label="Farm menu sections" aria-orientation="vertical"
            onKeyDown={(event) => {
              const index = TABS.findIndex(({ id }) => id === tab);
              const next = event.key === "ArrowDown" ? (index + 1) % TABS.length
                : event.key === "ArrowUp" ? (index + TABS.length - 1) % TABS.length
                : event.key === "Home" ? 0 : event.key === "End" ? TABS.length - 1 : null;
              if (next === null) return;
              event.preventDefault();
              event.stopPropagation();
              setSection(TABS[next].id);
              event.currentTarget.querySelectorAll("button")[next]?.focus();
            }}>
            {TABS.map(({ id, label, icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                id={`sa-journal-tab-${id}`}
                aria-selected={tab === id}
                tabIndex={tab === id ? 0 : -1}
                aria-controls={`sa-journal-panel-${id}`}
                className={clsx("sa-journal-tab", tab === id && "is-on")}
                ref={tabRefs[id]}
                onClick={() => setSection(id)}
              >
                {icon ? (
                  <span className="sa-section-art" aria-hidden="true" style={{ backgroundImage: `url(/stackacres-td/ui/${icon}.png)` }} />
                ) : (
                  <svg className="sa-section-art" aria-hidden="true" viewBox="0 0 14 14" fill="currentColor">
                    <path fillRule="evenodd" d="M5 0h4v2h1V1h2v1h1v2h-1v1h2v4h-2v1h1v2h-1v1h-2v-1H9v2H5v-2H4v1H2v-1H1v-2h1V9H0V5h2V4H1V2h1V1h2v1h1zM5 4v1H4v4h1v1h4V9h1V5H9V4z" />
                  </svg>
                )}
                {label}
                {ready[id] && tab !== id && <span className="sa-journal-tab-dot" aria-label="something is ready" />}
              </button>
            ))}
          </div>

          {tab === "today" && (
            <div role="tabpanel" id="sa-journal-panel-today" aria-labelledby="sa-journal-tab-today" className="sa-journal-panel">
              {story && (
                <section className="sa-journal-card sa-ray-guide" aria-label="A home for hens">
                  <p className="sa-journal-kicker">With Ray · A home for hens</p>
                  <h3>{story.label}</h3>
                  <p>{story.text}</p>
                  <p>{story.why}</p>
                  <div className="sa-journal-foot-actions">
                    {onPractice && <button type="button" className="sa-journal-replay" onClick={() => { onClose(); onPractice(); }}>Practice free</button>}
                    {onNextLesson && <button type="button" className="sa-journal-replay" onClick={onNextLesson}>{story.reply}</button>}
                    <button type="button" className="sa-journal-replay" onClick={() => onRest(true)}>I’ll explore on my own</button>
                  </div>
                </section>
              )}
              {canWalk && firstDays.state.rayRest && !firstDays.state.hidden && (
                <button type="button" className="sa-journal-replay" onClick={() => onRest(false)}>Walk with Ray again</button>
              )}
              {!story && <NowBlock cue={view.now} onFlour={() => {
                setSection("flour");
                itemsTab.current?.focus();
              }} />}
              {goal && (
                <section className="sa-journal-card sa-ray-guide" aria-labelledby="sa-ray-guide-title" data-testid="farm-goal" data-goal={goal.id}>
                  <h3 id="sa-ray-guide-title">Ray&apos;s guide</h3>
                  <p><strong>{goal.label}</strong></p>
                  <p>{goal.hint}</p>
                  {goal.why && <p>{goal.why}</p>}
                  <div className="sa-journal-foot-actions">
                    {goal.opens === "board" && (
                      <button type="button" className="sa-journal-replay" onClick={() => {
                        setSection("board");
                        boardTab.current?.focus();
                      }}>Open the Farm Board</button>
                    )}
                    <button type="button" className="sa-journal-replay" onClick={() => {
                      setSection("progress");
                      progressTab.current?.focus();
                    }}>See what this leads to</button>
                  </div>
                </section>
              )}
              <details className="sa-starter-checklist">
                <summary>Ray’s lessons around the Homestead</summary>
                {RAY_LESSONS.map(id => (
                  <section key={id} className="sa-journal-card sa-ray-guide">
                    <h3>{RAY_LESSON_BOOK[id].label}</h3>
                    <p>{RAY_LESSON_BOOK[id].text}</p>
                    <p>{RAY_LESSON_BOOK[id].why}</p>
                  </section>
                ))}
              </details>
              {view.waiting.length === 0 && <p className="sa-journal-foot">Nothing waiting on your farm.</p>}
              {view.waiting.length > 0 && (
                <section className="sa-journal-block" aria-labelledby="sa-journal-waiting">
                  <h3 id="sa-journal-waiting">{view.newFarm ? "On the farm" : "While you were out"}</h3>
                  <ul className="sa-journal-waiting">
                    {view.waiting.map((row) => (
                      <li key={row.key} className={row.ready ? "is-ready" : undefined}>
                        <span className="sa-journal-waiting-label">{row.label}</span>
                        <span className="sa-journal-waiting-detail">{row.detail}</span>
                        {row.fill !== null && (
                          <span className="sa-journal-meter" aria-hidden="true">
                            <span style={{ width: `${Math.min(1, Math.max(0, row.fill)) * 100}%` }} />
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              <div className="sa-objective-links">
                {!firstDays.state.hidden && (
                  <details className="sa-starter-checklist" open={firstDaysNext(firstDays.state) !== null}>
                    <summary>First days checklist</summary>
                    <FirstDaysCard state={firstDays.state} nextStep={view.milestoneStep} onReadLetter={firstDays.onReadLetter} onHide={firstDays.onHide} />
                  </details>
                )}
                <div className="sa-journal-foot-actions">
                  <button type="button" className="sa-journal-replay" onClick={firstDays.onReadLetter}>
                    Read Ray&apos;s letter
                  </button>
                  {firstDays.state.hidden && (
                    <button type="button" className="sa-journal-replay" onClick={firstDays.onShow}>
                      Show the first-days list
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === "board" && (
            <div role="tabpanel" id="sa-journal-panel-board" aria-labelledby="sa-journal-tab-board" className="sa-journal-panel">
              <p className="sa-sheet-note">
                Claim your Gold here when a job is done. For town deliveries, open the Supply Board at the sign on Country Road or Post Office counter.
              </p>
              {view.bus && <SupplyBusCard bus={view.bus} />}
              {view.board.length > 0 && (
                <section className="sa-journal-block" aria-labelledby="sa-journal-board">
                  <h3 id="sa-journal-board">Farm Board · Today</h3>
                  {view.boardChanges && <p className="sa-sheet-note">{view.boardChanges}</p>}
                  <BoardLines lines={view.board} onClaim={onClaimBoard} />
                  <p className="sa-journal-foot">
                    <strong>{influenceTier(view.influence).label}</strong> · {townFavorLine(view.influence)}
                  </p>
                </section>
              )}
              {!view.bus && view.board.length === 0 && <p className="sa-journal-foot">Nothing on the board yet. Check back after a bit of work.</p>}
            </div>
          )}

          {tab === "items" && (
            <div role="tabpanel" id="sa-journal-panel-items" aria-labelledby="sa-journal-tab-items" className="sa-journal-panel">
              <FarmItems inventory={inventory} initialItem={section === "flour" ? "flour" : null} />
            </div>
          )}

          {tab === "fish" && (
            <div role="tabpanel" id="sa-journal-panel-fish" aria-labelledby="sa-journal-tab-fish" className="sa-journal-panel">
              <StackAcresFishLog angler={angler} inventory={inventory} />
            </div>
          )}

          {tab === "people" && (
            <div role="tabpanel" id="sa-journal-panel-people" aria-labelledby="sa-journal-tab-people" className="sa-journal-panel">
              {lead && (
                <section className="sa-journal-card sa-ray-guide" aria-label="Word from Ray">
                  <h3>Ray on {lead.name}</h3>
                  <p>{lead.line}</p>
                </section>
              )}
              <StackAcresPeople rows={people} readNeighbours={readNeighbours} />
            </div>
          )}

          {tab === "progress" && (
            <div role="tabpanel" id="sa-journal-panel-progress" aria-labelledby="sa-journal-tab-progress" className="sa-journal-panel">
              <h3>Milestones</h3>
              <p className="sa-sheet-note">Earn these milestones in any order. Choose one to see what it takes.</p>
              <ul className="sa-goals-list">
                {view.chapters.map((chapter) => (
                  <li key={chapter.number}>
                    <details>
                      <summary>
                        <span className="sa-section-art" aria-hidden="true"
                          style={{ backgroundImage: `url(/stackacres-td/ui/items/${MILESTONE_ART[chapter.number - 1]}.png)` }} />
                        <h4>{chapter.title}</h4>
                        {chapter.done && <span className="sa-earned"><Check size={16} aria-hidden="true" /> Earned</span>}
                      </summary>
                      <p>{chapter.blurb}</p>
                      <ul>
                        {chapter.steps.map((step) => (
                          <StepLines key={step.kind} step={step} />
                        ))}
                      </ul>
                      {chapter.goal && <p>{chapter.goal.line}</p>}
                    </details>
                  </li>
                ))}
              </ul>
              <section className="sa-journal-block" aria-labelledby="sa-journal-skills">
                <h3 id="sa-journal-skills">Skills</h3>
                <ul className="sa-journal-waiting">
                  {view.skills.map((skill) => (
                    <li key={skill.skill}>
                      <span className="sa-journal-waiting-label">
                        {skill.label} &middot; level {skill.level}
                      </span>
                      <span className="sa-journal-waiting-detail">
                        {skill.maxed ? "As good as it gets" : `${skill.intoLevel} of ${skill.levelSpan} to the next`}
                      </span>
                      <span className="sa-journal-waiting-detail">{skill.blurb}</span>
                      <span className="sa-journal-meter" aria-hidden="true">
                        <span style={{ width: `${skill.fraction * 100}%` }} />
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
              {view.community && <CommunityCard community={view.community} />}
              {view.market && <MarketRoad market={view.market} />}
              {view.revival && <RevivalCard revival={view.revival} />}
              <section className="sa-journal-block" aria-labelledby="sa-journal-reach">
                <h3 id="sa-journal-reach">
                  Your reach <span className="sa-journal-standing">Standing {view.standing} of {view.standingMax}</span>
                </h3>
                <ul className="sa-journal-reach">
                  {view.reach.map((step) => (
                    <li key={step.flag} className={step.done ? "is-done" : undefined}>
                      <span className="sa-journal-tick" aria-hidden="true">
                        {step.done ? <Check size={12} /> : null}
                      </span>
                      <span>
                        {step.label}
                        {step.cost && !step.done && <span className="sa-journal-opens">{step.cost}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
                {view.nextMilestoneOpens.length > 0 && <p className="sa-journal-foot">Any one more opens {view.nextMilestoneOpens.join(", ")}.</p>}
              </section>
            </div>
          )}

          {tab === "settings" && (
            <div role="tabpanel" id="sa-journal-panel-settings" aria-labelledby="sa-journal-tab-settings" className="sa-journal-panel">
              {settings}
            </div>
          )}

        </div>
      </section>
    </div>
  );
}
