import { addressLines } from "@/lib/address";
import journeysJson from "@/framework/journeys.json";
import complianceJson from "@/framework/compliance.json";

export type FieldType =
  | "text" | "textarea" | "select" | "state" | "number" | "money"
  | "zip" | "date" | "seg" | "multi" | "grid" | "head" | "places" | "states" | "mustdyn";

export type Field = {
  k: string; l: string; t?: FieldType; hint?: string; o?: string[];
  rows?: string[]; req?: 1; half?: 1; step?: string; showIf?: [string, string]; hideIf?: [string, string];
};
export type Step = { title: string; note?: string; fields: Field[]; review?: boolean };
export type Journey = {
  label: string; sub: string;
  stages: [string, string][];
  folders: [string, string, string][];
  tasks: string[];
  steps: Step[];
};

export const FRAMEWORK_VERSION: string = (journeysJson as any).version;
export const JOURNEYS = (journeysJson as any).journeys as Record<string, Journey>;
export const STATES = (journeysJson as any).states as string[];
export const COMPLIANCE = complianceJson as any;
export const JOURNEY_KEYS = Object.keys(JOURNEYS) as Array<keyof typeof JOURNEYS & string>;

export const isJourney = (k: string): boolean => JOURNEY_KEYS.includes(k);
export const journey = (k: string): Journey => JOURNEYS[k];

export const hasValue = (v: unknown): boolean => {
  if (Array.isArray(v)) return v.length > 0;
  if (v && typeof v === "object") return Object.keys(v).length > 0;
  return v !== undefined && v !== null && String(v).trim() !== "";
};

export const visible = (f: Field, data: Record<string, any>): boolean =>
  (!f.showIf || data[f.showIf[0]] === f.showIf[1]) && (!f.hideIf || data[f.hideIf[0]] !== f.hideIf[1]);

/** Fields on a step that are required AND currently shown. */
export const missingFields = (step: Step, data: Record<string, any>): Field[] =>
  step.fields.filter((f) => f.req && visible(f, data) && !hasValue(data[f.k]));

export const money = (v: unknown): string => {
  const n = Number(String(v ?? "").replace(/[^0-9.]/g, ""));
  return isFinite(n) && n > 0 ? "$" + Math.round(n).toLocaleString() : "";
};

export const fileTitle = (f: { journey: string; data: any }): string => {
  const d = f.data || {};
  if (d.street) return addressLines({ street: d.street, unit: d.unit }).line1;
  if (f.journey === "buy") return "Home search";
  if (f.journey === "rent") return "Rental search";
  if (d.purpose) return d.purpose;
  return JOURNEYS[f.journey]?.label ?? "File";
};
