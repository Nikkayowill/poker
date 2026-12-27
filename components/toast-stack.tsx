"use client";

import { useCallback, useEffect, useState } from "react";

const TOAST_MS = 3200;

interface ToastItem {
  key: string;
  text: string;
}

/** Shows each queued line for a moment, then drops it. `onQueued` tells the owner to empty its queue. */
export function ToastStack<T>({ className, queue, toToast, onQueued }: {
  className: string;
  queue: T[];
  /** Must be a stable function: the queue is taken again when it changes. */
  toToast: (entry: T) => ToastItem;
  onQueued: () => void;
}) {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    if (queue.length === 0) return;
    const timer = window.setTimeout(() => {
      setItems((current) => [...current, ...queue.map(toToast)]);
      onQueued();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [queue, toToast, onQueued]);

  const removeItem = useCallback((key: string) => {
    setItems((current) => current.filter((existing) => existing.key !== key));
  }, []);

  return (
    <div className={`${className}-stack`} role="status" aria-live="polite">
      {items.map((item) => <ToastLine key={item.key} className={className} item={item} onDone={removeItem} />)}
    </div>
  );
}

function ToastLine({ className, item, onDone }: {
  className: string;
  item: ToastItem;
  onDone: (key: string) => void;
}) {
  const { key, text } = item;
  useEffect(() => {
    const timer = window.setTimeout(() => onDone(key), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [key, onDone]);

  return <p className={className}>{text}</p>;
}
