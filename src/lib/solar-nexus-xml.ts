import {
  monthlySrec,
  type FinanceOffers,
  type ProposalDraft,
  type UtilityChoice,
} from "./proposal-model.ts";

const MAX_XML_CHARS = 1_500_000;

export type SolarNexusImport = {
  clientName: string;
  clientPhone: string;
  clientEmail: string;
  address: string;
  zip: string;
  state: string;
  date: string;
  utilityName: string;
  projectDescription: string;
  solarNexusId: string;
  leadSource: string;
  offers: FinanceOffers | null;
};

type El = { tag: string; children: El[]; text: string };

export function parseSolarNexusProject(xml: string): SolarNexusImport {
  if (xml.length > MAX_XML_CHARS) throw new Error("That XML export is too large to import.");
  const project = documentChildren(xml).find((node) => sameTag(node.tag, "project"));
  if (!project) throw new Error("This XML does not look like a Solar Nexus project.");

  const customer = customerParticipant(project);
  const contact = customer ? first(customer, "contacts", "contact") : undefined;
  const location = first(project, "site", "location") ?? customerAddress(customer);
  const utilityName = utilityFrom(project);

  const firstName = text(contact, "firstName");
  const lastName = text(contact, "lastName");
  const clientName = [firstName, lastName].filter(Boolean).join(" ") || text(project, "name");

  return {
    clientName,
    clientPhone: formatPhone(text(first(contact, "phoneNumber"), "number")),
    clientEmail: text(first(contact, "emailAddress"), "address"),
    address: formatAddress(location),
    zip: text(location, "zipCode"),
    state: text(location, "state").toUpperCase(),
    date: text(project, "dateInitiated").slice(0, 10),
    utilityName,
    projectDescription: text(project, "description"),
    solarNexusId: solarNexusId(project),
    leadSource: text(project, "leadSource"),
    offers: offersFromPreference(text(project, "financePreference")),
  };
}

export function applySolarNexusImport(draft: ProposalDraft, imported: SolarNexusImport): ProposalDraft {
  const next: ProposalDraft = { ...draft };
  if (imported.clientName) next.clientName = imported.clientName;
  if (imported.clientPhone) next.clientPhone = imported.clientPhone;
  if (imported.clientEmail) next.clientEmail = imported.clientEmail;
  if (imported.address) next.address = imported.address;
  if (imported.zip) next.zip = imported.zip;
  if (imported.state) {
    next.state = imported.state;
    next.monthlyRec = monthlySrec(imported.state, next.yearOneKwh);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(imported.date)) next.date = imported.date;
  if (imported.projectDescription) next.projectDescription = imported.projectDescription;
  if (imported.solarNexusId) next.solarNexusId = imported.solarNexusId;
  if (imported.utilityName) {
    const choice: UtilityChoice = {
      id: "solar-nexus",
      name: imported.utilityName,
      ratePerKwh: next.utilityRate,
    };
    next.utilityName = imported.utilityName;
    next.utilityId = choice.id;
    next.utilityOptions = [choice];
  }
  if (imported.offers) next.offers = imported.offers;
  return next;
}

export function solarNexusStatus(imported: SolarNexusImport): string {
  const who = imported.clientName || "the customer";
  const id = imported.solarNexusId ? ` Solar Nexus ${imported.solarNexusId}.` : "";
  const lead = imported.leadSource ? ` Lead source: ${imported.leadSource}.` : "";
  const utility = imported.utilityName
    ? ` Utility: ${imported.utilityName}.`
    : imported.zip
      ? " No utility was in the export. Look up the zip for the rate."
      : "";
  return `Imported ${who}.${id}${lead}${utility}`.replace(/\s+/g, " ").trim();
}

function offersFromPreference(value: string): FinanceOffers | null {
  const preference = value.trim().toLowerCase();
  if (!preference || preference === "-" || preference === "none" || preference === "unknown") return null;
  const offers: FinanceOffers = {
    cash: /cash|purchase|outright/.test(preference),
    ownership: /loan|credit|ownership|finance/.test(preference),
    propel: /esa|propel|prepaid|lease|ppa/.test(preference),
  };
  if (!offers.cash && !offers.ownership && !offers.propel) return null;
  return offers;
}

function customerParticipant(project: El): El | undefined {
  const people = children(first(project, "participants"), "participant");
  return (
    people.find((person) =>
      children(first(person, "roles"), "role").some((role) => role.text.trim() === "CUSTOMER"),
    ) ?? people[0]
  );
}

function customerAddress(customer: El | undefined): El | undefined {
  const addresses = children(first(customer, "addresses"), "address");
  return (
    addresses.find((address) => text(address, "addressUse") === "PROJECT") ??
    addresses.find((address) => text(address, "addressUse") === "MAILING") ??
    addresses[0]
  );
}

function utilityFrom(project: El): string {
  const systems = children(first(project, "electricDistributionSystems"), "electricDistributionSystem");
  for (const system of systems) {
    const named =
      text(system, "name") ||
      text(system, "utilityName") ||
      text(system, "companyName") ||
      text(system, "provider") ||
      system.text.trim();
    if (named) return named;
  }
  return "";
}

function solarNexusId(project: El): string {
  const ids = children(first(project, "applicationReferenceIds"), "applicationReferenceId");
  const match =
    ids.find((item) => text(item, "idSource").toLowerCase() === "solarnexus") ?? ids[0];
  return text(match, "idValue");
}

function formatAddress(location: El | undefined): string {
  if (!location) return "";
  const cityLine = [text(location, "city"), text(location, "state")].filter(Boolean).join(", ");
  const tail = [cityLine, text(location, "zipCode")].filter(Boolean).join(" ");
  return [text(location, "line1"), tail].filter(Boolean).join(", ");
}

function formatPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  const local = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
  if (local.length !== 10) return raw.trim();
  return `(${local.slice(0, 3)}) ${local.slice(3, 6)}-${local.slice(6)}`;
}

function sameTag(left: string, right: string): boolean {
  return left.toLowerCase() === right.toLowerCase();
}

function first(el: El | undefined, ...tags: string[]): El | undefined {
  let current = el;
  for (const tag of tags) {
    current = current?.children.find((child) => sameTag(child.tag, tag));
    if (!current) return undefined;
  }
  return current;
}

function children(el: El | undefined, tag: string): El[] {
  return el?.children.filter((child) => sameTag(child.tag, tag)) ?? [];
}

function text(el: El | undefined, tag: string): string {
  return el?.children.find((child) => sameTag(child.tag, tag))?.text.trim() ?? "";
}

function documentChildren(xml: string): El[] {
  const root: El = { tag: "", children: [], text: "" };
  const stack: El[] = [root];
  const tags = /<\/?([A-Za-z_][\w:.-]*)\b[^>]*?\/?>/g;
  let cursor = 0;
  for (const match of xml.matchAll(tags)) {
    const index = match.index ?? 0;
    const raw = xml.slice(cursor, index);
    const current = stack[stack.length - 1];
    if (current && raw) current.text += decodeXml(raw);
    cursor = index + match[0].length;
    const tag = match[1]?.split(":").pop();
    if (!tag || tag === "xml") continue;
    const token = match[0];
    if (token.startsWith("</")) {
      if (stack.length > 1 && stack[stack.length - 1]?.tag === tag) stack.pop();
      continue;
    }
    const node: El = { tag, children: [], text: "" };
    current?.children.push(node);
    if (!token.endsWith("/>")) stack.push(node);
  }
  return root.children;
}

function decodeXml(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/</g, "<")
    .replace(/>/g, ">")
    .replace(/"/g, '"')
    .replace(/'/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&/g, "&");
}
