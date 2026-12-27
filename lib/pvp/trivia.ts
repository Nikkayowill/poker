import { defineDuelGame, otherSeat, type DuelOutcome, type DuelSeat } from "./match-contract";
import { secureRandomInt, shuffleWith, type RandomInt } from "./secure-random";
import { TRIVIA_QUESTIONS, type TriviaQuestion } from "./trivia-questions";

/**
 * Trivia Showdown: seven questions, either seat may answer at any moment, and a question closes when both have
 * answered or time runs out.
 */

/** Odd, so a match always has a decider: a tie refunds both stakes. */
export const TRIVIA_QUESTION_COUNT = 7;

export const TRIVIA_QUESTION_MS = 12_000;

export const TRIVIA_REVEAL_MS = 2_500;

/** Seven maximum speed bonuses are worth less than one correct answer, so speed only breaks ties. */
export const TRIVIA_CORRECT_POINTS = 1000;
export const TRIVIA_SPEED_BONUS = 140;

export interface TriviaAnswerRecord {
  choice: number;
  /** When it was locked in, epoch ms. */
  at: number;
  correct: boolean;
  points: number;
}

export interface TriviaState {
  /** Ids into TRIVIA_QUESTIONS, in play order. Length TRIVIA_QUESTION_COUNT. */
  questionIds: string[];
  index: number;
  openedAt: number;
  /** When it closed, or null while it is still open. The reveal runs from here. */
  revealAt: number | null;
  /** answers[question][seat]. Null where that seat did not answer. */
  answers: (TriviaAnswerRecord | null)[][];
  scores: number[];
  /** The seat that quit, or null. */
  resignedBy: DuelSeat | null;
  choiceOrders?: number[][];
}

export type TriviaPhase = "question" | "reveal" | "done";

/** What the board sends. Shape-checked here, never trusted from the wire. */
export interface TriviaMove {
  type: "answer";
  question: number;
  choice: number;
}

export interface TriviaQuestionView {
  category: string;
  prompt: string;
  choices: string[];
  answerIndex?: number;
}

export interface TriviaSeatView {
  score: number;
  answered: boolean;
  choice?: number;
  correct?: boolean;
  points?: number;
}

export interface TriviaSnapshot {
  /** Which seat this view was built for. Null for a spectator. */
  viewer: DuelSeat | null;
  total: number;
  questionNumber: number;
  phase: TriviaPhase;
  /** Null once the match is over, or if the open question has left the bank. */
  question: TriviaQuestionView | null;
  /** Milliseconds left in the current phase, from `now`. Zero when done. */
  remainingMs: number;
  phaseMs: number;
  seats: TriviaSeatView[];
  history: boolean[][];
}

const BY_ID = new Map(TRIVIA_QUESTIONS.map((question) => [question.id, question]));

function questionAt(state: TriviaState, index: number): TriviaQuestion | null {
  const id = state.questionIds[index];
  return id === undefined ? null : BY_ID.get(id) ?? null;
}

/** Falls back to bank order for a legacy match, or when the bank entry has changed since. */
function choiceOrder(state: TriviaState, index: number, question: TriviaQuestion): number[] {
  const identity = question.choices.map((_choice, position) => position);
  const stored = state.choiceOrders?.[index];
  if (!stored || stored.length !== identity.length) return identity;
  const sorted = [...stored].sort((a, b) => a - b);
  return sorted.every((value, position) => value === position) ? stored : identity;
}

export function triviaAnswerPoints(openedAt: number, at: number): number {
  const elapsed = Math.min(Math.max(at - openedAt, 0), TRIVIA_QUESTION_MS);
  const remainingFraction = 1 - elapsed / TRIVIA_QUESTION_MS;
  return TRIVIA_CORRECT_POINTS + Math.round(TRIVIA_SPEED_BONUS * remainingFraction);
}

export function triviaPhase(state: TriviaState): TriviaPhase {
  if (state.resignedBy !== null) return "done";
  if (state.index >= state.questionIds.length) return "done";
  return state.revealAt === null ? "question" : "reveal";
}

/** Must return null when nothing was due, or both players livelock on the version guard. */
function advanced(state: TriviaState, now: number): TriviaState | null {
  if (triviaPhase(state) === "done") return null;

  let next = state;
  let changed = false;

  for (;;) {
    if (next.revealAt === null) {
      const deadline = next.openedAt + TRIVIA_QUESTION_MS;
      if (now < deadline) break;
      next = { ...next, revealAt: deadline };
      changed = true;
      continue;
    }

    const revealEnds = next.revealAt + TRIVIA_REVEAL_MS;
    if (now < revealEnds) break;

    const index = next.index + 1;
    next = { ...next, index, openedAt: revealEnds, revealAt: null };
    changed = true;
    if (index >= next.questionIds.length) break;
  }

  return changed ? next : null;
}

function readMove(move: unknown): TriviaMove | null {
  if (typeof move !== "object" || move === null) return null;
  const claim = move as Partial<TriviaMove>;
  if (claim.type !== "answer") return null;
  if (!Number.isInteger(claim.question) || !Number.isInteger(claim.choice)) return null;
  const question = claim.question as number;
  const choice = claim.choice as number;
  if (question < 0 || choice < 0 || choice > 3) return null;
  return { type: "answer", question, choice };
}

export const TRIVIA_DUEL = defineDuelGame<TriviaState, unknown, TriviaSnapshot>({
  id: "trivia",
  label: "Trivia",

  createState(_seed, now, randomInt: RandomInt = secureRandomInt) {
    const picked = shuffleWith(TRIVIA_QUESTIONS, randomInt).slice(0, TRIVIA_QUESTION_COUNT);
    return {
      questionIds: picked.map((question) => question.id),
      choiceOrders: picked.map((question) =>
        shuffleWith(question.choices.map((_choice, position) => position), randomInt),
      ),
      index: 0,
      openedAt: now,
      revealAt: null,
      answers: picked.map(() => [null, null]),
      scores: [0, 0],
      resignedBy: null,
    };
  },

  applyMove(state, seat, move, now) {
    const current = advanced(state, now) ?? state;

    const phase = triviaPhase(current);
    if (phase === "done") return { reject: "This match is over." };
    if (phase === "reveal") return { reject: "That question has closed." };

    const claim = readMove(move);
    if (!claim) return { reject: "That is not an answer." };
    if (claim.question !== current.index) return { reject: "That question has moved on." };

    const row = current.answers[current.index];
    if (!row) return { reject: "That question has moved on." };
    if (row[seat]) return { reject: "You have already answered this one." };

    const question = questionAt(current, current.index);
    // The claim is a shown position; the answer key is in bank order.
    const correct =
      question !== null && choiceOrder(current, current.index, question)[claim.choice] === question.answerIndex;
    const points = correct ? triviaAnswerPoints(current.openedAt, now) : 0;

    const nextRow: (TriviaAnswerRecord | null)[] = row.map((existing, entrySeat) =>
      entrySeat === seat ? { choice: claim.choice, at: now, correct, points } : existing,
    );
    const answers = current.answers.map((entry, index) =>
      index === current.index ? nextRow : entry,
    );
    const scores = current.scores.map((score, index) =>
      index === seat ? score + points : score,
    );

    const bothAnswered = nextRow.length === 2 && nextRow.every((entry) => entry !== null);

    return {
      next: {
        ...current,
        answers,
        scores,
        revealAt: bothAnswered ? now : current.revealAt,
      },
    };
  },

  tick(state, now) {
    return advanced(state, now);
  },

  result(state) {
    if (state.resignedBy !== null) {
      return { winner: otherSeat(state.resignedBy), reason: "Resigned" };
    }
    if (state.index < state.questionIds.length) return null;

    const first = state.scores[0] ?? 0;
    const second = state.scores[1] ?? 0;
    if (first === second) return { winner: null, reason: `${first} - ${second}` };
    const winner: DuelSeat = first > second ? 0 : 1;
    const outcome: DuelOutcome = {
      winner,
      reason: `${Math.max(first, second)} - ${Math.min(first, second)}`,
    };
    return outcome;
  },

  snapshot(state, seat, now) {
    const current = advanced(state, now) ?? state;
    const phase = triviaPhase(current);
    const revealing = phase === "reveal";
    const total = current.questionIds.length;
    const question = phase === "done" ? null : questionAt(current, current.index);
    const row = current.answers[current.index] ?? [];

    const seats: TriviaSeatView[] = [0, 1].map((index) => {
      const answer = row[index] ?? null;
      const hidden = answer !== null && !revealing && index !== seat;
      const view: TriviaSeatView = {
        score: (current.scores[index] ?? 0) - (hidden ? answer.points : 0),
        // Public for both seats: it says that they answered, never what, and
        // the lamp lighting up across the table is the tension.
        answered: answer !== null,
      };
      if (answer && (revealing || index === seat)) {
        view.choice = answer.choice;
        view.correct = answer.correct;
        view.points = answer.points;
      }
      return view;
    });

    const order = question ? choiceOrder(current, current.index, question) : [];
    const view: TriviaQuestionView | null = question
      ? {
          category: question.category,
          prompt: question.prompt,
          choices: order.map((bankIndex) => question.choices[bankIndex] ?? ""),
        }
      : null;
    if (view && revealing) view.answerIndex = question ? order.indexOf(question.answerIndex) : -1;

    const remainingMs =
      phase === "done"
        ? 0
        : revealing
          ? Math.max(0, (current.revealAt ?? now) + TRIVIA_REVEAL_MS - now)
          : Math.max(0, current.openedAt + TRIVIA_QUESTION_MS - now);

    return {
      viewer: seat,
      total,
      questionNumber: Math.min(current.index + 1, total),
      phase,
      question: view,
      remainingMs,
      phaseMs: phase === "done" ? 0 : revealing ? TRIVIA_REVEAL_MS : TRIVIA_QUESTION_MS,
      seats,
      // Only questions already played out. The open one is not here, or the
      // reveal would have leaked a question early.
      history: current.answers
        .slice(0, current.index)
        .map((entry) => [entry[0]?.correct ?? false, entry[1]?.correct ?? false]),
    };
  },

  resign(state, seat) {
    return { ...state, resignedBy: seat };
  },
});
