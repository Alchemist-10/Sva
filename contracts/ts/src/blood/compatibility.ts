// Reference data for donor notification matching only. Never shown as advice: blood banks cross-match and the blood centre decides.
// Sources and per-component reasoning: docs/research/blood-compatibility.md.

export const ABO_RH_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;
export type AboRhGroup = (typeof ABO_RH_GROUPS)[number];

export const TRANSFUSION_COMPONENTS = ["whole_blood", "red_cells", "platelets", "plasma"] as const;
export type TransfusionComponent = (typeof TRANSFUSION_COMPONENTS)[number];

export const COMPATIBILITY_SOURCES: readonly { id: string; title: string; url: string; clause: string; accessed: string }[] = [
  {
    id: "nsbc-2022",
    title: "National Standards for Blood Centres, Ministry of Health and Family Welfare, Government of India, 2022",
    url: "https://clinicalestablishments.mohfw.gov.in/sites/default/files/2022-07/1491_1.pdf",
    clause: "8.12.1, 8.12.3, 8.12.4",
    accessed: "2026-12-10",
  },
  {
    id: "lifeblood-compat",
    title: "Component compatibility, Australian Red Cross Lifeblood",
    url: "https://www.lifeblood.com.au/health-professionals/products/component-compatibility",
    clause: "Red cells, Platelets and Plasma tables",
    accessed: "2026-12-10",
  },
];

// Each list: exact match first, then donor groups that serve the fewest recipients, ties in ABO_RH_GROUPS order.
const TABLE: Record<TransfusionComponent, Record<AboRhGroup, readonly AboRhGroup[]>> = {
  whole_blood: {
    "A+": ["A+", "A-"], "A-": ["A-"], "B+": ["B+", "B-"], "B-": ["B-"],
    "AB+": ["AB+", "AB-"], "AB-": ["AB-"], "O+": ["O+", "O-"], "O-": ["O-"],
  },
  red_cells: {
    "A+": ["A+", "A-", "O+", "O-"],
    "A-": ["A-", "O-"],
    "B+": ["B+", "B-", "O+", "O-"],
    "B-": ["B-", "O-"],
    "AB+": ["AB+", "A+", "B+", "AB-", "A-", "B-", "O+", "O-"],
    "AB-": ["AB-", "A-", "B-", "O-"],
    "O+": ["O+", "O-"],
    "O-": ["O-"],
  },
  platelets: {
    "A+": ["A+"], "A-": ["A-"], "B+": ["B+"], "B-": ["B-"],
    "AB+": ["AB+"], "AB-": ["AB-"], "O+": ["O+"], "O-": ["O-"],
  },
  plasma: {
    "A+": ["A+", "A-", "AB+", "AB-"],
    "A-": ["A-", "A+", "AB+", "AB-"],
    "B+": ["B+", "B-", "AB+", "AB-"],
    "B-": ["B-", "B+", "AB+", "AB-"],
    "AB+": ["AB+", "AB-"],
    "AB-": ["AB-", "AB+"],
    "O+": ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"],
    "O-": ["O-", "O+", "A+", "A-", "B+", "B-", "AB+", "AB-"],
  },
};

export function donorGroupsFor(patient: AboRhGroup, component: TransfusionComponent): readonly AboRhGroup[] {
  return TABLE[component][patient];
}
