"use client";

import { INSTITUTION_IDS, INSTITUTION_LABELS, type CommunitySupply } from "@/lib/stackacres/institutions";
import { REVIVAL_MAX_STAGE, type RevivalStages } from "@/lib/stackacres/revival";
import { Check, MapPin, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import clsx from "clsx";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import type { FarmBoardLine } from "@/lib/stackacres/farm-board";
import type { JournalBus, JournalCue, JournalMarket, JournalStep, JournalView } from "@/lib/stackacres/journal";
import { clockLabel } from "@/lib/stackacres/clock";
import { machineItemNoun } from "@/lib/stackacres/machine-items";
import { BUS_LEAVES_HOUR } from "@/lib/stackacres/supply-bus";
import { rayPortrait, type RayMood } from "@/lib/stackacres/ray-portrait";
import type { FirstDaysState } from "@/lib/stackacres/first-days";
import { FirstDaysCard } from "./stackacres-first-days";

/**
 * The farm menu opens on Objectives.
 *
 * Replaces the goals sheet, which listed the six chapters and nothing else.
 * Three blocks, in the order a player actually asks the questions: what is
 * waiting on me, what is my farm working toward, and how far does it reach.
 * See lib/stackacres/journal.ts for why they are one sheet rather than five
 * screens.
 *
 * Every number here is derived, never fetched: the sheet re-renders off the
 * same state the optimistic layer patches, so a bed watered a moment ago is
 * already off the "gone dry" line before the server has answered.
 */

/** Ray's face matches the register of the line, not the player's mood. */
const CUE_PORTRAIT: Record<JournalCue["kind"], RayMood> = {
  hungry: "sad",
  collect: "happy",
  contract: "happy",
  bus: "surprised",
  "bus-soon": "neutral",
  ship: "happy",
  harvest: "happy",
  water: "tired",
  sow: "happy",
  seeds: "neutral",
  caller: "surprised",
  make: "happy",
  build: "happy",
  gather: "neutral",
  reach: "neutral",
  idle: "neutral",
};

function NowBlock({ cue }: { cue: JournalCue }) {
  return (
    <div className="sa-journal-now" data-cue={cue.kind}>
      <img src={rayPortrait(CUE_PORTRAIT[cue.kind])} alt="" />
      <div>
        <p className="sa-journal-kicker">Next step</p>
        <p className="sa-journal-now-line">&ldquo;{cue.line}&rdquo;</p>
        {cue.where && (
          <p className="sa-journal-where">
            <MapPin size={12} aria-hidden="true" /> {cue.where}
          </p>
        )}
      </div>
    </div>
  );
}

/** What the farm has sent the town's shelter and grocery through the Supply Board. */
function CommunityCard({ community }: { community: CommunitySupply }) {
  return (
    <section className="sa-journal-card sa-journal-market" aria-label="Community supply">
      <h3>Community supply</h3>
      <p className="sa-journal-market-count">
        {community.shelter.toLocaleString()} to the {INSTITUTION_LABELS.shelter} · {community.grocery.toLocaleString()} to the {INSTITUTION_LABELS.grocery}
      </p>
    </section>
  );
}

/** How far the town's four institutions have been restored. Each is repaired at its own building in the City. */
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

/** The road to owning the Market, or what is left owed on it. */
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

/** What a board line's period is called, in the player's words rather than
 *  "daily"/"weekly". The long line is the only one that survives midnight. */
const SLOT_WHEN: Record<FarmBoardLine["slot"], string> = {
  easy: "Today",
  steady: "Today",
  long: "This week",
};

function rewardText(line: FarmBoardLine): string {
  return `${line.goldReward.toLocaleString()} Gold, ${line.influenceReward} Influence`;
}

/**
 * The supply bus, given pride of place: it is what the farm is for. When it is not here the card says when it
 * comes and what the barn already has for it; when it is, how much is still to load; and always how the last
 * one left.
 */
function SupplyBusCard({ bus }: { bus: JournalBus }) {
  const { view, phase } = bus;
  const here = phase.kind === "here";
  const title = here
    ? view.full
      ? "The bus is full"
      : `The bus is here until ${clockLabel(BUS_LEAVES_HOUR)}`
    : phase.kind === "due"
      ? "The bus comes this morning"
      : phase.daysAway === 1
        ? "The bus comes tomorrow morning"
        : `The bus comes in ${phase.daysAway} days`;
  return (
    <div className={clsx("sa-journal-order", view.full && "is-done")} data-bus={phase.kind}>
      <span className="sa-journal-order-kicker">Supply bus &middot; the town&rsquo;s order</span>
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
          <MapPin size={12} aria-hidden="true" /> Load the truck at the Homestead road; it unloads in Town Square
        </span>
      )}
      {view.last && (
        <span className="sa-journal-board-pay">
          {view.last.status === "full"
            ? `Last bus left full: ${view.last.paid.toLocaleString()} Gold`
            : view.bareShelves
              ? `Last bus left short, so the shelves are bare. Fill this one.`
              : "Last bus left short."}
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
              <button type="button" className="sa-journal-board-claim" onClick={() => onClaim(line.code)}>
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
      {/* A met line shows what it cost, not "20,000 / 200 Gold": the
          ratio is there to show a shortfall, and there isn't one. */}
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

const CHAPTER_ART = ["crop-wheat", "crop-carrot", "crop-lettuce", "animal-cow"];

const TABS = [
  { id: "next", label: "Objectives", icon: "icons/journal" },
  { id: "farm", label: "Chapters", icon: "mui/glyph-read" },
  { id: "items", label: "Items", icon: "mui/tool-bag" },
  { id: "week", label: "Board", icon: "icons/coin" },
  { id: "activity", label: "Farm", icon: "items/animal-hen" },
  { id: "skills", label: "Skills", icon: "items/tool-golden-spade" },
  { id: "town", label: "Town", icon: "mui/glyph-shop" },
] as const;

type JournalTab = (typeof TABS)[number]["id"];

export function StackAcresJournalSheet({
  view,
  tools,
  items,
  onClaimBoard,
  firstDays,
  onClose,
}: {
  view: JournalView;
  tools: ReactNode;
  items: ReactNode;
  onClaimBoard: (code: string) => void;
  /** The first-days list (lib/stackacres/first-days.ts) and what its buttons do. */
  firstDays: { state: FirstDaysState; onReadLetter: () => void; onHide: () => void; onShow: () => void };
  onClose: () => void;
}) {
  const { closeButtonRef, onBackdropMouseDown } = useModalDismiss(onClose);
  const [tab, setTab] = useState<JournalTab>("next");
  const rest = view.board;
  const chapter = view.currentChapter;
  const nextBuild = chapter?.steps.find((step) => !step.built);
  const ready = {
    week: view.board.some((line) => line.claimable),
    activity: view.waiting.some((row) => row.ready),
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
              setTab(TABS[next].id);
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
                onClick={() => setTab(id)}
              >
                <span className="sa-section-art" aria-hidden="true" style={{ backgroundImage: `url(/stackacres-td/ui/${icon}.png)` }} />
                {label}
                {(id === "week" || id === "activity") && ready[id] && tab !== id && <span className="sa-journal-tab-dot" aria-label="something is ready" />}
              </button>
            ))}
          </div>

          {tab === "next" && (
            <div role="tabpanel" id="sa-journal-panel-next" aria-labelledby="sa-journal-tab-next" className="sa-journal-panel">
              <button type="button" className="sa-current-chapter" onClick={() => {
                setTab("farm");
                document.getElementById("sa-journal-tab-farm")?.focus();
              }}>
                {chapter ? (
                  <>
                    <span className="sa-chapter-art" aria-hidden="true"
                      style={{ backgroundImage: `url(/stackacres-td/ui/items/${CHAPTER_ART[chapter.number - 1]}.png)` }} />
                    <span className="sa-chapter-overview">
                      <small>Chapter {chapter.number} of {view.chapters.length}</small>
                      <strong>{chapter.title}</strong>
                      {chapter.blurb}
                    </span>
                  </>
                ) : <strong>All chapters complete</strong>}
                <span className="sa-chapter-link">Chapters →</span>
              </button>
              {nextBuild && (
                <div className="sa-chapter-cost">
                  <strong>{nextBuild.name}</strong>
                  <StepCosts step={nextBuild} />
                </div>
              )}
              <NowBlock cue={view.now} />
              <div className="sa-objective-links">
                {!firstDays.state.hidden && (
                  <details className="sa-starter-checklist">
                    <summary>First days checklist</summary>
                    <FirstDaysCard state={firstDays.state} onReadLetter={firstDays.onReadLetter} onHide={firstDays.onHide} />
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

          {tab === "items" && (
            <div role="tabpanel" id="sa-journal-panel-items" aria-labelledby="sa-journal-tab-items" className="sa-journal-panel">
              {items}
            </div>
          )}

          {tab === "week" && (
            <div role="tabpanel" id="sa-journal-panel-week" aria-labelledby="sa-journal-tab-week" className="sa-journal-panel">
              {view.bus && <SupplyBusCard bus={view.bus} />}
              {rest.length > 0 && (
                <section className="sa-journal-block" aria-labelledby="sa-journal-board">
                  <h3 id="sa-journal-board">Today</h3>
                  <BoardLines lines={rest} onClaim={onClaimBoard} />
                </section>
              )}
              {!view.bus && rest.length === 0 && <p className="sa-journal-foot">Nothing on the board yet. Check back after a bit of work.</p>}
            </div>
          )}

          {tab === "activity" && (
            <div role="tabpanel" id="sa-journal-panel-activity" aria-labelledby="sa-journal-tab-activity" className="sa-journal-panel">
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
            </div>
          )}

          {tab === "farm" && (
            <div role="tabpanel" id="sa-journal-panel-farm" aria-labelledby="sa-journal-tab-farm" className="sa-journal-panel">
              <ol className="sa-goals-list">
                {view.chapters.map((chapter) => (
                  <li key={chapter.number} className={clsx(chapter.done && "is-done", chapter.current && "is-current")}>
                    <span className="sa-goals-num" aria-hidden="true">
                      {chapter.done ? <Check size={14} /> : chapter.number}
                    </span>
                    {/* Only the chapter the farm is on is open: the rest are one line each. */}
                    <details open={chapter.current}>
                      <summary>
                        <h4>
                          {chapter.title}
                          {chapter.done && <span className="sa-sr"> (done)</span>}
                        </h4>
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
              </ol>
            </div>
          )}

          {tab === "skills" && (
            <div role="tabpanel" id="sa-journal-panel-skills" aria-labelledby="sa-journal-tab-skills" className="sa-journal-panel">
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
            </div>
          )}

          {tab === "town" && (
            <div role="tabpanel" id="sa-journal-panel-town" aria-labelledby="sa-journal-tab-town" className="sa-journal-panel">
              {view.market && <MarketRoad market={view.market} />}
              {view.community && <CommunityCard community={view.community} />}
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
                        {step.brings.length > 0 && <span className="sa-journal-opens">Brings {step.brings.join(" and ")}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
                {view.nextMilestoneOpens.length > 0 && <p className="sa-journal-foot">Any one more opens {view.nextMilestoneOpens.join(", ")}.</p>}
                {view.callers.length > 0 && (
                  <ul className="sa-journal-callers">
                    {view.callers.map((caller) => (
                      <li key={caller.traveler} className={caller.state === "ready" ? "is-ready" : undefined}>
                        <strong>{caller.name}</strong>{" "}
                        {caller.state === "waiting"
                          ? "is about, and you've not spoken yet"
                          : caller.state === "ready"
                            ? `is ready for: ${caller.detail}`
                            : caller.detail}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          )}

        </div>
      </section>
    </div>
  );
}
