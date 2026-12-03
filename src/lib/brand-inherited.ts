/**
 * Brand context fields a business takes from a shared default instead of its own words
 * (marketflow-api shareddefaults.MergeBrand, plan item B7). A Forever business inherits its
 * positioning, audience, offers, proof, buyer worries, voice and sample lines from the shared
 * Forever brand brief; any Kenyan business inherits the mixed name style and the English + Swahili
 * ad language from MarketFlow. Inherited fields are read only until the owner presses Customise;
 * a save stores only what differs from the default, so an unchanged field stays inherited.
 */

/** Fields every Kenyan business inherits from MarketFlow, not from the Forever brief. */
const MARKETFLOW_FIELDS = new Set(["actor_name_style", "ad_language"]);

/** The badge an inherited field carries. */
export function inheritedLabel(field: string): string {
  return MARKETFLOW_FIELDS.has(field) ? "MarketFlow default" : "Forever default";
}

/** True when field shows a shared default the owner has not chosen to customise yet. */
export function showsDefault(inherited: string[] | undefined, customised: ReadonlySet<string>, field: string): boolean {
  return (inherited ?? []).includes(field) && !customised.has(field);
}
