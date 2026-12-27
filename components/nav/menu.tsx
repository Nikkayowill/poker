"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useBrowserPlatform } from "@/components/shell/browser-only";
import clsx from "clsx";
import Link from "next/link";
import { selectSound, tapSound } from "@/lib/audio/ui-sounds";

export type MenuItem =
  | { kind: "link"; label: string; href: string; icon?: React.ReactNode }
  | { kind: "action"; label: string; onSelect: () => void; icon?: React.ReactNode; tone?: "danger"; disabled?: boolean }
  | { kind: "separator" };

const isFocusable = (item: MenuItem) => item.kind !== "separator";

export function Menu({
  label,
  trigger,
  items: allItems,
  align = "end",
}: {
  label: string;
  trigger: React.ReactNode;
  items: MenuItem[];
  align?: "start" | "end";
}) {
  const platform = useBrowserPlatform();
  const items = platform === "web" ? allItems : allItems.filter(
    item => item.kind !== "link" || !/^\/store(?:[/?]|$)/.test(item.href),
  );
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const itemRefs = useRef<Array<HTMLElement | null>>([]);
  const menuId = useId();

  const focusableIndexes = items.flatMap((item, index) => (isFocusable(item) ? [index] : []));

  const close = useCallback((returnFocus = true) => {
    setOpen(false);
    setActiveIndex(-1);
    if (returnFocus) triggerRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current?.contains(event.target as Node)) return;
      close(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open, close]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      close();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, close]);

  useEffect(() => {
    if (!open) return;
    const onLeave = () => close(false);
    window.addEventListener("orientationchange", onLeave);
    window.addEventListener("resize", onLeave);
    return () => {
      window.removeEventListener("orientationchange", onLeave);
      window.removeEventListener("resize", onLeave);
    };
  }, [open, close]);

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    itemRefs.current[activeIndex]?.focus();
  }, [open, activeIndex]);

  const step = (delta: number) => {
    if (focusableIndexes.length === 0) return;
    const current = focusableIndexes.indexOf(activeIndex);
    const next = current === -1
      ? (delta > 0 ? 0 : focusableIndexes.length - 1)
      : (current + delta + focusableIndexes.length) % focusableIndexes.length;
    setActiveIndex(focusableIndexes[next]);
  };

  const onTriggerKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      setOpen(true);
      setActiveIndex(focusableIndexes[0] ?? -1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      setActiveIndex(focusableIndexes[focusableIndexes.length - 1] ?? -1);
    }
  };

  const onMenuKeyDown = (event: React.KeyboardEvent) => {
    switch (event.key) {
      case "Escape":
        event.preventDefault();
        close();
        break;
      case "ArrowDown":
        event.preventDefault();
        step(1);
        break;
      case "ArrowUp":
        event.preventDefault();
        step(-1);
        break;
      case "Home":
        event.preventDefault();
        setActiveIndex(focusableIndexes[0] ?? -1);
        break;
      case "End":
        event.preventDefault();
        setActiveIndex(focusableIndexes[focusableIndexes.length - 1] ?? -1);
        break;
      case "Tab":
        close(false);
        break;
      default:
        break;
    }
  };

  return (
    <div className="app-menu" ref={rootRef}>
      <button
        type="button"
        ref={triggerRef}
        className="app-menu-trigger"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onPointerDown={(event) => {
          if (event.pointerType !== "touch") return;
          event.preventDefault();
          tapSound();
          if (open) close();
          else setOpen(true);
        }}
        onClick={() => {
          tapSound();
          return open ? close() : setOpen(true);
        }}
        onKeyDown={onTriggerKeyDown}
      >
        {trigger}
      </button>

      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={label}
          className={clsx("app-menu-panel", align === "start" && "app-menu-panel-start")}
          onKeyDown={onMenuKeyDown}
        >
          {items.map((item, index) => {
            if (item.kind === "separator") {
              return <hr key={`sep-${index}`} className="app-menu-separator" aria-hidden="true" />;
            }
            const shared = {
              role: "menuitem" as const,
              className: clsx(
                "app-menu-item",
                item.kind === "action" && item.tone === "danger" && "app-menu-item-danger",
                item.kind === "action" && item.disabled && "app-menu-item-disabled",
              ),
              // Roving tabindex: only the active item is tabbable, so the menu
              // is one stop rather than one stop per entry.
              tabIndex: index === activeIndex ? 0 : -1,
              onMouseEnter: () => setActiveIndex(index),
            };
            const content = <>{item.icon}<span>{item.label}</span></>;
            if (item.kind === "link") {
              return (
                <Link
                  {...shared}
                  key={item.label}
                  href={item.href}
                  ref={(el) => { itemRefs.current[index] = el; }}
                  onClick={() => { tapSound(); close(false); }}
                >
                  {content}
                </Link>
              );
            }
            return (
              <button
                {...shared}
                key={item.label}
                type="button"
                aria-disabled={item.disabled || undefined}
                ref={(el) => { itemRefs.current[index] = el; }}
                onClick={() => {
                  if (item.disabled) return;
                  selectSound();
                  close(false);
                  item.onSelect();
                }}
              >
                {content}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
