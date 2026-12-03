import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { blankDraft, systemComponentRows } from "./proposal-model.ts";
import { proposalJsonPath, proposalRoofPath, proposalStem } from "./proposal-blob-path.ts";
import { applySolarNexusImport, parseSolarNexusProject } from "./solar-nexus-xml.ts";
import { nrelApiKey } from "./nrel-key.ts";
import {
  customerFirstName,
  isProposalId,
  newProposalId,
  parseProposalDraft,
  parseStoredProposal,
  snapshotFromDraft,
} from "./proposal-snapshot.ts";
import {
  DEFAULT_CALENDLY_URL,
  DEFAULT_FROM_ADDRESS,
  DEFAULT_PUBLIC_PROPOSAL_BASE_URL,
  NOTHING_SENT_NOTICE,
  emailPreviewAllowed,
  proposalEmailEnabled,
  renderProposalEmail,
  resolveFromAddress,
  resolvePublicProposalBaseUrl,
  runEmailDelivery,
} from "./proposal-email.ts";

const ID = "abcdefghijklmnopqrstuv";

describe("proposal ids", () => {
  it("uses at least 128 bits of crypto randomness", () => {
    let length = 0;
    const id = newProposalId((bytes) => {
      length = bytes.length;
      bytes.fill(7);
    });
    assert.equal(length, 16);
    assert.equal(id.length, 22);
    assert.equal(isProposalId(id), true);
    assert.equal(isProposalId("short"), false);
    assert.equal(isProposalId("../etc/passwd-pad-pad"), false);
  });
});

describe("customer snapshot", () => {
  it("strips lookup data and keeps the roof image out of the JSON", () => {
    const image = `data:image/png;base64,${Buffer.from("roof").toString("base64")}`;
    const parsed = parseProposalDraft({
      ...blankDraft(),
      id: "local-draft-id",
      utilityId: "nrel-secret",
      utilityOptions: [{ id: "nrel-secret", name: "Internal only", ratePerKwh: 0.2 }],
      imageDataUrl: image,
      batteryCount: 0,
      evChargerCount: 0,
    });
    assert.equal(parsed.utilityId, "");
    assert.deepEqual(parsed.utilityOptions, []);
    const { stored, roof } = snapshotFromDraft(parsed, ID, "2026-12-03T00:00:00.000Z");
    assert.equal(roof?.contentType, "image/png");
    assert.equal(Buffer.from(roof?.bytes ?? []).toString(), "roof");
    const json = JSON.stringify(stored);
    assert.doesNotMatch(json, /utilityOptions|utilityId|nrel-secret|local-draft-id|data:image/);
    assert.equal(stored.roofImage?.contentType, "image/png");
    const roundTrip = parseStoredProposal(json);
    assert.equal(roundTrip?.id, ID);
    assert.equal(roundTrip?.roofImage?.contentType, "image/png");
  });

  it("omits zero-count component rows", () => {
    const rows = systemComponentRows(blankDraft());
    assert.equal(
      rows.some((row) => row.label === "Batteries"),
      false,
    );
    assert.equal(
      rows.some((row) => row.label === "EV chargers"),
      false,
    );
    assert.equal(
      rows.some((row) => row.label === "Solar modules"),
      true,
    );
    const withStorage = systemComponentRows({
      ...blankDraft(),
      batteryCount: 2,
      batteryModel: "Tesla Powerwall 3 DC Battery",
      evChargerCount: 1,
      evChargerModel: "Tesla Wall Connector",
    });
    assert.equal(
      withStorage.some((row) => row.label === "Batteries"),
      true,
    );
    assert.equal(
      withStorage.some((row) => row.label === "EV chargers"),
      true,
    );
  });
});

describe("proposal links and email gate", () => {
  it("keeps email off unless the flag is explicitly on", async () => {
    for (const value of [undefined, "", "false", "no", "0", "off"]) {
      assert.equal(proposalEmailEnabled(value), false);
    }
    for (const value of ["true", "TRUE", "1", "yes", "on"]) {
      assert.equal(proposalEmailEnabled(value), true);
    }
    let calls = 0;
    const skipped = await runEmailDelivery({
      flag: undefined,
      send: async () => {
        calls += 1;
      },
    });
    assert.deepEqual(skipped, { sent: false, notice: NOTHING_SENT_NOTICE });
    assert.equal(calls, 0);
    const sent = await runEmailDelivery({
      flag: "true",
      send: async () => {
        calls += 1;
      },
    });
    assert.deepEqual(sent, { sent: true });
    assert.equal(calls, 1);
  });

  it("uses the request origin only when the public base URL is unset outside production", () => {
    assert.equal(
      resolvePublicProposalBaseUrl({
        configured: "https://proposals.example.test/extra/",
        vercelEnv: "production",
        requestOrigin: "https://preview.example.test",
      }),
      "https://proposals.example.test/extra",
    );
    assert.equal(
      resolvePublicProposalBaseUrl({
        configured: undefined,
        vercelEnv: "preview",
        requestOrigin: "https://proposal-git-feature.vercel.app",
      }),
      "https://proposal-git-feature.vercel.app",
    );
    assert.equal(
      resolvePublicProposalBaseUrl({
        configured: undefined,
        vercelEnv: "production",
        requestOrigin: "https://proposal-theta-blue.vercel.app",
      }),
      DEFAULT_PUBLIC_PROPOSAL_BASE_URL,
    );
    assert.equal(resolveFromAddress(undefined), DEFAULT_FROM_ADDRESS);
    assert.equal(
      resolveFromAddress(" Solar Desk <desk@publicservicesolar.com> "),
      "Solar Desk <desk@publicservicesolar.com>",
    );
  });

  it("hides the email preview route in production", () => {
    assert.equal(emailPreviewAllowed(undefined), true);
    assert.equal(emailPreviewAllowed("preview"), true);
    assert.equal(emailPreviewAllowed("production"), false);
  });
});

describe("solar nexus email", () => {
  const html = renderProposalEmail({
    customerName: "Jordan Hale",
    preparerNote: "See you Thursday. <script>alert(1)</script>",
    proposalUrl: "https://proposals.publicservicesolutions.com/p/abcdefghijklmnopqrstuv",
    calendlyUrl: DEFAULT_CALENDLY_URL,
    assetBaseUrl: "https://proposals.publicservicesolutions.com",
  });

  it("uses the first name and the company template", () => {
    assert.equal(customerFirstName("Jordan Hale"), "Jordan");
    assert.equal(customerFirstName("   "), "Customer");
    assert.match(html, /Your Solar Proposal Is Ready!/);
    assert.match(html, /Dear Jordan,/);
    assert.equal(html.match(/View Your Custom Proposal/g)?.length, 2);
    assert.match(html, /Schedule My Proposal Review/);
    assert.match(html, new RegExp(DEFAULT_CALENDLY_URL.replaceAll("/", "\\/")));
    assert.match(
      html,
      /https:\/\/proposals\.publicservicesolutions\.com\/p\/abcdefghijklmnopqrstuv/,
    );
    assert.match(html, /#F0B31E/);
    assert.match(html, /#DB3A31/);
    assert.match(html, /In-House Installation Team/);
    assert.match(html, /Lifetime Workmanship Warranty/);
    assert.match(html, /Financing That Fits You/);
    assert.match(html, /Trusted Since 2018/);
    assert.match(html, /Premium Installation Partners/);
    assert.match(html, /Why Buy From Us\?/);
    assert.match(html, /Ready to Review\?/);
    assert.match(html, /Tony Lostracco/);
    assert.match(html, /\(888\) 270-2884/);
    assert.match(html, /tony@publicservicesolar\.com/);
    assert.match(html, /\(844\) 700-9782/);
    assert.match(html, /www\.PublicServiceSolar\.com/);
    assert.match(html, /340 E Broad Street, Unit 1A, Burlington, NJ 08016/);
    assert.match(html, /Burlington, NJ/);
    assert.match(html, /Levittown, PA/);
    assert.match(html, /Naples, FL/);
    assert.match(html, /NJ HIC #13VH10538000/);
    assert.match(html, /PA HIC #148404/);
    assert.match(html, /FL HIC #EC13013997/);
    assert.match(html, /\/email\/logo\.png/);
    assert.match(html, /\/email\/rec\.png/);
    assert.match(html, /\/email\/franklin\.png/);
    assert.match(html, /\/email\/enphase\.png/);
    assert.match(html, /\/email\/tesla\.png/);
    assert.match(html, /See you Thursday\./);
    assert.doesNotMatch(html, /<script>/);
  });

  it("leaves the note out when the preparer did not write one", () => {
    const plain = renderProposalEmail({
      customerName: "Jordan Hale",
      preparerNote: "   ",
      proposalUrl: "https://proposals.publicservicesolutions.com/p/abcdefghijklmnopqrstuv",
      calendlyUrl: DEFAULT_CALENDLY_URL,
      assetBaseUrl: "https://proposals.publicservicesolutions.com",
    });
    assert.doesNotMatch(plain, /See you Thursday/);
  });
});

describe("client bundle boundaries", () => {
  it("does not import blob or resend from the browser UI", () => {
    const files = [
      "src/components/proposal-studio.tsx",
      "src/components/proposal-send-dialog.tsx",
      "src/components/proposal-document.tsx",
      "src/routes/p/$id.tsx",
      "src/routes/email-preview.tsx",
    ];
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      assert.doesNotMatch(
        source,
        /@vercel\/blob|from "resend"|BLOB_READ_WRITE_TOKEN|RESEND_API_KEY/,
      );
    }
    const customer = readFileSync("src/routes/p/$id.tsx", "utf8");
    assert.doesNotMatch(customer, /AgreementSnapshot|<input|<textarea|<select/);
  });
});

const NEXUS_XML = `<?xml version="1.0"?>
<project>
<name>Smith, BLAIRE: Project</name>
<description>Solar Battery Storage EV Charging Roofing Services</description>
<applicationReferenceIds>
<applicationReferenceId>
<idValue>1365213</idValue>
<idSource>SolarNexus</idSource>
</applicationReferenceId>
</applicationReferenceIds>
<participants type="array">
<participant>
<contacts type="array">
<contact>
<firstName>BLAIRE</firstName>
<lastName>Smith</lastName>
<phoneNumber>
<number>7326476657</number>
<primary>false</primary>
</phoneNumber>
<emailAddress>
<address>BLAIRE@gmail.com</address>
</emailAddress>
</contact>
</contacts>
<addresses type="array">
<address>
<addressUse>MAILING</addressUse>
<line1>119 cedarwood dr</line1>
<city>Brick</city>
<state>NJ</state>
<zipCode>08723</zipCode>
</address>
</addresses>
<roles type="array">
<role>CUSTOMER</role>
</roles>
</participant>
</participants>
<dateInitiated>2026-12-02 16:37:00 -0500</dateInitiated>
<leadSource>Google Solar Ads</leadSource>
<financePreference>-</financePreference>
<electricDistributionSystems type="array">
<electricDistributionSystem>
<name>Jersey Central Power & Light</name>
</electricDistributionSystem>
</electricDistributionSystems>
<site>
<location>
<addressUse>PROJECT</addressUse>
<line1>119 cedarwood dr</line1>
<city>Brick</city>
<state>NJ</state>
<zipCode>08723</zipCode>
</location>
</site>
</project>`;

describe("solar nexus xml", () => {
  it("fills the intake from the project export", () => {
    const imported = parseSolarNexusProject(NEXUS_XML);
    assert.equal(imported.clientName, "BLAIRE Smith");
    assert.equal(imported.clientPhone, "(732) 647-6657");
    assert.equal(imported.clientEmail, "BLAIRE@gmail.com");
    assert.equal(imported.address, "119 cedarwood dr, Brick, NJ 08723");
    assert.equal(imported.zip, "08723");
    assert.equal(imported.state, "NJ");
    assert.equal(imported.date, "2026-12-02");
    assert.equal(imported.projectDescription, "Solar Battery Storage EV Charging Roofing Services");
    assert.equal(imported.utilityName, "Jersey Central Power & Light");
    assert.equal(imported.solarNexusId, "1365213");
    assert.equal(imported.offers, null);
    const draft = applySolarNexusImport(blankDraft(), imported);
    assert.equal(draft.clientName, "BLAIRE Smith");
    assert.equal(draft.state, "NJ");
    assert.equal(draft.offers?.cash, true);
  });

  it("maps a loan preference onto Credit Human only", () => {
    const imported = parseSolarNexusProject(
      NEXUS_XML.replace(
        "<financePreference>-</financePreference>",
        "<financePreference>Credit Human loan</financePreference>",
      ),
    );
    assert.deepEqual(imported.offers, { cash: false, ownership: true, propel: false });
  });

  it("names blob files with the customer and the id", () => {
    const stem = proposalStem("James Davis", ID);
    assert.equal(stem, `James Davis_${ID}`);
    assert.equal(proposalJsonPath(stem), `James Davis_${ID}.json`);
    assert.equal(proposalRoofPath(stem), `James Davis_${ID}.roof`);
    assert.equal(proposalStem("  ../James/Davis  ", ID).includes("/"), false);
  });

  it("uses the public NREL demo key when no key is configured", () => {
    assert.equal(nrelApiKey({}), "DEMO_KEY");
    assert.equal(nrelApiKey({ NREL_API_KEY: "  real-key  " }), "real-key");
  });
});

