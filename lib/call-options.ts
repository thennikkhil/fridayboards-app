export const CALL_REACTION_TOPIC = "museboard.call.reaction";
export const CALL_LOOK_ATTRIBUTE = "museboard.camera-look";

export const CALL_LOOKS = [
  { id: "original", label: "Original" },
  { id: "warm", label: "Warm" },
  { id: "cool", label: "Cool" },
  { id: "mono", label: "Mono" },
  { id: "soft", label: "Soft" },
] as const;

export type CallLook = (typeof CALL_LOOKS)[number]["id"];

export function getCallLook(value: string | undefined): CallLook {
  return CALL_LOOKS.find(({ id }) => id === value)?.id ?? "original";
}

export const CALL_REACTIONS = [
  { id: "like", emoji: "👍", label: "Thumbs up" },
  { id: "heart", emoji: "❤️", label: "Heart" },
  { id: "clap", emoji: "👏", label: "Applause" },
  { id: "laugh", emoji: "😂", label: "Laugh" },
  { id: "party", emoji: "🎉", label: "Celebrate" },
  { id: "raise", emoji: "🙌", label: "Raised hands" },
] as const;

export type CallReaction = (typeof CALL_REACTIONS)[number];

const MAX_REACTION_BYTES = Math.max(...CALL_REACTIONS.map(({ id }) => id.length));

export function parseCallReaction(payload: Uint8Array): CallReaction | undefined {
  if (payload.byteLength > MAX_REACTION_BYTES) return;
  const value = new TextDecoder("utf-8", { ignoreBOM: true }).decode(payload);
  return CALL_REACTIONS.find(({ id }) => id === value);
}
