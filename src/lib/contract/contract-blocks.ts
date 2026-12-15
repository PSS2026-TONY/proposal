/**
 * Contract text blocks used by the generator, copied from the conditional-block
 * spec (nj_conditional_blocks.json, schema draft-8). Roof text comes from
 * ROOF_ONLY.pdf with every dollar amount replaced by a {{token}} the tool fills.
 * Edit the spec first, then copy the change here.
 */
export const CONTRACT_BLOCKS = {
  "source": "nj_conditional_blocks.json (schema draft-8)",
  "roof": {
    "heading": "GAF Golden Pledge Lifetime Roofing System:",
    "baseBullets": [
      "Install GAF Deck Armor under-layment",
      "Replacement plywood as needed up to 4 sheets included",
      "Install new aluminum drip edge to perimeter edges",
      "Install GAF Storm Guard Water and Ice shield at eaves and valleys",
      "Includes removal and disposal of one layer of shingles",
      "Install GAF Hip and Ridge caps",
      "Install GAF Weather Blocker starter shingles around perimeter edges",
      "Install GAF Snow Country Ridge Vent along ridge",
      "Install new plumbing pipe vent flashing for each plumbing vent",
      "GAF HDZ Lifetime Shingles",
      "GAF Golden Pledge Warranty",
      "Skylights - PSS will make water tight the exterior around the flash kits for the existing skylights not being replaced. The lifespan of the skylights frames, flash kits and glass are unknown to PSS and if they leak from the skylight itself in the future PSS will provide an estimate to replace them, but they are not included in our warranty.",
      "Existing Gutters will be left as-is the day of the installation."
    ],
    "extraPlywoodSuffix": ", after 4 sheets each additional sheet is {{roof_plywood_extra_sheet_price}} per sheet",
    "extraLayerClause": "each additional layer of shingles removed and disposed after the first layer is an additional {{roof_extra_layer_price}}.",
    "dumpsterSelfManagedBullet": "Rental of a dumpster for project materials only. Dumpster to be delivered and stored on site and pickup immediately after project installation complete. Public Service Solar (PSS) is not the dumpster rental company or the dumpster delivery company. PSS is not responsible for the dumpster or any of its contents while it awaits use and/or pickup from the 3rd party dumpster company. When the dumpster physically gets picked up is not in PSS's control. PSS is not responsible for any and all damage that the dumpster placement and/or contents may cause to the property and/or surrounding property. IF the customer would like to order and manage the rental of a dumpster for their property Public Service Solar will send a new agreement for {{roof_dumpster_credit}} less and the size needed for your home and the customer may proceed with ordering themselves",
    "veluxSentence": "IF the customer would like NEW Standard size Velux Glass fixed-non opening Skylights they would be {{roof_skylight_velux_fixed_price}} each installed.",
    "veluxTrailingSentence": "Special order sizes and/or mechanical or remote controlled specialty type skylights chosen at a later date by the customer will require a new agreement with updated specific pricing..",
    "guttersSentence": "IF the customer would like NEW GUTTERS installed we will do this at {{roof_gutter_price_per_lf}} per linear feet for 5 inch gutters and downspouts, and special alterations and/or size (example 6 inch) will be require a new agreement with updated specific pricing.",
    "guttersWithGuardsSentence": "IF the customer would like NEW GUTTERS installed we will do this at {{roof_gutter_price_per_lf}} per linear feet for 5 inch gutters (with guards additional {{roof_gutter_guard_price_per_lf}} per Linear foot) and downspouts, and special alterations and/or size (example 6 inch) will be require a new agreement with updated specific pricing.",
    "warrantyHeading": "Warranty - Public Service Advantage:",
    "warrantyParagraph": "Public Service Solar (PSS) provides a Lifetime limited workmanship warranty on all materials & installation of your Roof shingle system: At any point, should any equipment fall under the manufacturer’s component specific warranty, PSS will resolve the issue at no cost to the homeowner.",
    "signatureTags": {
      "buyer_1_signature": "\\s_roof1",
      "buyer_1_date": "\\d_roof1",
      "buyer_2_signature": "\\s_roof2",
      "buyer_2_date": "\\d_roof2"
    }
  },
  "placeholderBlocks": {
    "battery.brand.tesla.component_line": "PLACEHOLDER",
    "battery.brand.franklin.component_line": "PLACEHOLDER",
    "battery.brand.enphase.component_line": "PLACEHOLDER",
    "battery.brand.franklin.generator_smart_module": "PLACEHOLDER",
    "battery.brand.tesla.expansion_pack": "PLACEHOLDER",
    "battery.count.1.override_text": "PLACEHOLDER",
    "battery.count.2.override_text": "PLACEHOLDER",
    "battery.count.3.override_text": "PLACEHOLDER",
    "finance.loan.credit_human": "PLACEHOLDER",
    "finance.prepaid_esa.propel": "PLACEHOLDER",
    "milestone.battery_materials_payment": "PLACEHOLDER",
    "milestone.battery_installation_payment": "PLACEHOLDER",
    "milestone.roof_completion_payment": "PARTIAL"
  }
} as const;
