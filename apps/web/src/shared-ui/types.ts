export type BadgeTone = "good" | "warn" | "bad" | "neutral";

export type ProductBadge = {
  label: string;
  tone: BadgeTone;
  title?: string;
};
