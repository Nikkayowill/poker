"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { buzz } from "../haptics";
import { dialogueNodeFor, type StoryChoice, type StoryDialogueNode, type StoryIntent } from "./dialogue";
import type { StoryEvent } from "./events";
import { applyEventToView, type StackAcresStoryView } from "./state";
import type { TravelerId } from "./travelers";

export interface StoryAnchor {
  readonly x: number;
  readonly y: number;
}

export interface StoryDialogueState {
  readonly traveler: TravelerId;
  readonly at: StoryAnchor;
  readonly node: StoryDialogueNode;
}

export interface UseStackAcresStoryOptions {
  readonly view: StackAcresStoryView | null;
  readonly submit: (intent: StoryIntent) => Promise<void>;
}

export interface StackAcresStoryController {
  readonly view: StackAcresStoryView | null;
  readonly dialogue: StoryDialogueState | null;
  readonly busy: boolean;
  open(traveler: TravelerId, at: StoryAnchor): void;
  close(): void;
  choose(choice: StoryChoice): Promise<void>;
  noteEvent(event: StoryEvent): void;
}

interface EventBatch {
  readonly base: StackAcresStoryView | null;
  readonly events: readonly StoryEvent[];
}

export function useStackAcresStory({ view, submit }: UseStackAcresStoryOptions): StackAcresStoryController {
  const [anchor, setAnchor] = useState<{ traveler: TravelerId; at: StoryAnchor } | null>(null);
  const [busy, setBusy] = useState(false);
  const [batch, setBatch] = useState<EventBatch>({ base: null, events: [] });

  const viewRef = useRef(view);
  const queueRef = useRef<StoryEvent[]>([]);
  const flushTimer = useRef<number | null>(null);

  useEffect(() => {
    viewRef.current = view;
    queueRef.current = [];
  }, [view]);

  useEffect(
    () => () => {
      if (flushTimer.current !== null) window.clearTimeout(flushTimer.current);
    },
    [],
  );

  const displayed = useMemo(() => {
    if (view === null) return null;
    if (batch.base !== view) return view;
    return batch.events.reduce(applyEventToView, view);
  }, [view, batch]);

  const node = useMemo(() => {
    if (anchor === null || displayed === null) return null;
    return dialogueNodeFor(anchor.traveler, displayed.travelers[anchor.traveler]);
  }, [anchor, displayed]);

  useEffect(() => {
    if (node !== null) buzz(node.vibratePattern);
  }, [node]);

  const dialogue = useMemo<StoryDialogueState | null>(
    () => (anchor === null || node === null ? null : { traveler: anchor.traveler, at: anchor.at, node }),
    [anchor, node],
  );

  const open = useCallback((traveler: TravelerId, at: StoryAnchor) => {
    setAnchor({ traveler, at });
  }, []);

  const close = useCallback(() => {
    setAnchor(null);
  }, []);

  const choose = useCallback(
    async (choice: StoryChoice) => {
      if (node === null) return;
      const base = choice.commits ? node.onComplete : null;
      if (base === null) {
        setAnchor(null);
        return;
      }
      const intent = choice.reward === undefined ? base : { ...base, reward: choice.reward };
      setBusy(true);
      try {
        await submit(intent);
      } finally {
        setBusy(false);
      }
    },
    [node, submit],
  );

  const noteEvent = useCallback((event: StoryEvent) => {
    queueRef.current.push(event);
    if (flushTimer.current !== null) return;
    flushTimer.current = window.setTimeout(() => {
      flushTimer.current = null;
      setBatch({ base: viewRef.current, events: [...queueRef.current] });
    }, 0);
  }, []);

  return { view: displayed, dialogue, busy, open, close, choose, noteEvent };
}
