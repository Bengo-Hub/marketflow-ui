/**
 * Who a boost reaches, as simple presets (Sprint 18 L62). Meta does the finer targeting. "near" is
 * the wording when the ad shows around chosen places, where the country no longer applies; a
 * preset without it covers several countries and is offered for whole countries only.
 */
export const AUDIENCE_PRESETS: readonly {
  value: string;
  label: string;
  near?: string;
  countries: readonly string[];
  age_min: number;
  age_max?: number;
}[] = [
  { value: "ke-all", label: "All of Kenya, 18 and over", near: "Everyone 18 and over", countries: ["KE"], age_min: 18 },
  { value: "ke-young", label: "Kenya, young adults 18 to 34", near: "Young adults 18 to 34", countries: ["KE"], age_min: 18, age_max: 34 },
  { value: "ke-working", label: "Kenya, working adults 25 to 54", near: "Working adults 25 to 54", countries: ["KE"], age_min: 25, age_max: 54 },
  { value: "east-africa", label: "Kenya, Uganda and Tanzania, 18 and over", countries: ["KE", "UG", "TZ"], age_min: 18 },
];

export type AudiencePreset = (typeof AUDIENCE_PRESETS)[number]["value"];

export function audienceFor(value: string): { countries: string[]; age_min?: number; age_max?: number } {
  const p = AUDIENCE_PRESETS.find((x) => x.value === value) ?? AUDIENCE_PRESETS[0];
  return { countries: [...p.countries], age_min: p.age_min, age_max: p.age_max };
}
