import { describe, expect, it } from "vitest";
import { cleanDisplayName, displayNameSchema, isReservedDisplayName } from "./display-name";

describe("cleanDisplayName", () => {
  it("removes zero-width and direction-override characters", () => {
    expect(cleanDisplayName("A​d‮min")).toBe("Admin");
    expect(cleanDisplayName("‮nimda")).toBe("nimda");
  });

  it("folds full-width look-alikes and collapses spaces", () => {
    expect(cleanDisplayName("Ａｄｍｉｎ")).toBe("Admin");
    expect(cleanDisplayName("  Big    Stack ")).toBe("Big Stack");
  });

  it("caps stacked combining marks", () => {
    const zalgo = "a" + "\u0300".repeat(12);
    // NFKC folds the first mark into the letter (a with grave); three more are kept.
    expect(cleanDisplayName(zalgo)).toBe("\u00e0" + "\u0300".repeat(3));
  });

  it("keeps a script tag as plain text for React to escape", () => {
    expect(cleanDisplayName("<script>")).toBe("<script>");
  });
});

describe("displayNameSchema", () => {
  it("accepts an ordinary name and trims it", () => {
    expect(displayNameSchema.parse("  River Rat ")).toBe("River Rat");
  });

  it("rejects a name that is only invisible characters", () => {
    expect(displayNameSchema.safeParse("​​ㅤ").success).toBe(false);
  });

  it("rejects a name with nothing visible in it", () => {
    expect(displayNameSchema.safeParse("...").success).toBe(false);
  });

  it("measures length after cleaning, not before", () => {
    expect(displayNameSchema.safeParse(`${"a​".repeat(18)}`).success).toBe(true);
    expect(displayNameSchema.safeParse("a".repeat(19)).success).toBe(false);
  });

  it("rejects an enormous input without cleaning it first", () => {
    expect(displayNameSchema.safeParse("a".repeat(100_000)).success).toBe(false);
  });
});

describe("isReservedDisplayName", () => {
  it.each(["Admin", "ADMIN", "4dm1n", "Admin_Bob", "SysAdmin", "Ｓtack Chips", "xStackAcresx", "Moderator Mike"])(
    "blocks %s",
    (name) => expect(isReservedDisplayName(cleanDisplayName(name))).toBe(true),
  );

  it.each(["Kayo", "Badminton Pro", "Chip Leader", "Acres"])("allows %s", (name) => {
    expect(isReservedDisplayName(name)).toBe(false);
  });
});
