import { describe, expect, it } from "vitest";

import { CALL_LOOKS, CALL_REACTIONS, getCallLook, parseCallReaction } from "../lib/call-options";

const encoder = new TextEncoder();

describe("video call options", () => {
  it("recognizes the shared camera looks and falls back for missing or unknown values", () => {
    for (const { id } of CALL_LOOKS) expect(getCallLook(id)).toBe(id);
    expect(getCallLook(undefined)).toBe("original");
    expect(getCallLook("url(example)")).toBe("original");
  });

  it("decodes the supported reaction packets", () => {
    for (const reaction of CALL_REACTIONS) {
      expect(parseCallReaction(encoder.encode(reaction.id))).toEqual(reaction);
    }
  });

  it("ignores malformed, unknown, and oversized data packets", () => {
    expect(parseCallReaction(encoder.encode("other"))).toBeUndefined();
    expect(parseCallReaction(encoder.encode("clap "))).toBeUndefined();
    expect(parseCallReaction(encoder.encode("heart".repeat(200)))).toBeUndefined();
    expect(parseCallReaction(Uint8Array.of(0xff))).toBeUndefined();
  });
});
