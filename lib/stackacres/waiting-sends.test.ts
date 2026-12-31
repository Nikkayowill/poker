import { describe, expect, it, vi } from "vitest";
import { waitingSends } from "./waiting-sends";

describe("waitingSends", () => {
  it("holds a send until the earlier one is answered, refused or not", async () => {
    const queue = waitingSends();
    let answer!: () => void;
    let refuse!: (error: Error) => void;
    const sent = vi.fn();
    void queue.after(new Promise<void>((resolve) => { answer = resolve; })).then(() => sent("sow"));
    void queue.after(new Promise<void>((_, reject) => { refuse = reject; })).then(() => sent("swing"));
    await Promise.resolve();
    expect(sent).not.toHaveBeenCalled();

    answer();
    refuse(new Error("no"));
    await vi.waitFor(() => expect(sent.mock.calls).toEqual([["sow"], ["swing"]]));
  });

  it("lets every waiting send go at once when the page is being closed, and only once", async () => {
    const queue = waitingSends();
    let answer!: () => void;
    const sent = vi.fn();
    const never = new Promise<void>((resolve) => { answer = resolve; });
    void queue.after(never).then(() => sent("first"));
    void queue.after(never).then(() => sent("second"));

    queue.sendNow();
    await vi.waitFor(() => expect(sent.mock.calls).toEqual([["first"], ["second"]]));
    answer();
    await never;
    expect(sent).toHaveBeenCalledTimes(2);
  });
});
