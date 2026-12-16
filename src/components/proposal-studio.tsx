import { useEffect, useRef, useState } from "react";
import { ImagePlus, Printer, Save, Send, Trash2 } from "lucide-react";
import { ProposalDocument } from "@/components/proposal-document";
import { ProposalSendDialog } from "@/components/proposal-send-dialog";
import { ContractPanel } from "@/components/contract-panel";
import { TileImageSettings } from "@/components/tile-image-settings";
import {
  ADDERS,
  BATTERIES,
  EV_CHARGERS,
  INVERTERS,
  PANELS,
  BATTERY_BRANDS,
  batteryAdditionalPrice,
  batteryAddOnDollars,
  batteryCountFor,
  batteryOfferTotal,
  batteryCountPatch,
  batterySized,
  isLegacyBatteryOffer,
  blankDraft,
  dateInputValue,
  designSrc,
  emptyAdders,
  emptyBatteryOffers,
  equipmentGroups,
  fileToDesignUrl,
  financeOffers,
  isEnphaseInverter,
  isFranklinBattery,
  money,
  monthlyBillFromUsage,
  formatProposalDate,
  panelWatts,
  PREPARERS,
  preparerEmail,
  productTitle,
  proposalIncludesBattery,
  proposalIncludesRoof,
  proposalIncludesSolar,
  srecCaption,
  monthlySrec,
  optionContractPrice,
  syncEquipment,
  selectedProducts,
  utilityRateLabel,
  withContractPrice,
  type BatteryBrandId,
  type ProposalDraft,
  type UtilityChoice,
} from "@/lib/proposal-model";
import { deleteProposal, listProposals, saveProposal, type SavedProposal } from "@/lib/proposal-store";
import { publishProposal, type PublishResult } from "@/lib/proposal-share.functions";
import { lookupUtility } from "@/lib/utility-lookup";
import { houseImage } from "@/lib/house-image";
import { measureRoof } from "@/lib/roof-lookup";
import { quoteRoof, wholeRoofSqFt } from "@/lib/roof-quote";
import { roofUpsellsFor, type RoofUpsells } from "@/lib/roof-upsells";
import { applySolarNexusImport, parseSolarNexusProject, solarNexusStatus } from "@/lib/solar-nexus-xml";

const RATES = [8.99, 9.99, 10.99];

export function ProposalStudio() {
  const [draft, setDraft] = useState<ProposalDraft>(() => syncEquipment(blankDraft()));
  const [page, setPage] = useState<"intake" | "proposal">("intake");
  const [saved, setSaved] = useState<SavedProposal[]>([]);
  const [status, setStatus] = useState("");
  const [dragging, setDragging] = useState(false);
  const [lookingUp, setLookingUp] = useState(false);
  const [measuring, setMeasuring] = useState(false);
  const houseKey = useRef("");
  const [publishing, setPublishing] = useState(false);
  const [nexusXml, setNexusXml] = useState("");
  const [composer, setComposer] = useState<{
    result: PublishResult;
    customerName: string;
    customerEmail: string;
    preparedBy: string;
  } | null>(null);

  useEffect(() => {
    listProposals()
      .then(setSaved)
      .catch(() => setStatus("Saved proposals could not be loaded in this browser."));
  }, []);

  useEffect(() => {
    if (draft.imageSource === "aurora" || draft.imageSource === "none") return;
    if (draft.imageDataUrl && draft.imageSource !== "google") return;
    const address = draft.address.trim();
    const zip = draft.zip.trim();
    if (address.length < 8 || !/^\d{5}/.test(zip)) return;
    const key = `${address}|${zip}`;
    if (houseKey.current === key && draft.imageSource === "google") return;
    const timer = window.setTimeout(() => {
      void houseImage({ data: { address, zip } })
        .then((result) => {
          houseKey.current = key;
          setDraft((current) => {
            if (current.imageSource === "aurora" || current.imageSource === "none") return current;
            if (`${current.address.trim()}|${current.zip.trim()}` !== key) return current;
            if (current.imageDataUrl && current.imageSource !== "google") return current;
            return { ...current, imageDataUrl: result.dataUrl, imageSource: "google" };
          });
        })
        .catch(() => undefined);
    }, 800);
    return () => window.clearTimeout(timer);
  }, [draft.address, draft.zip, draft.imageSource, draft.imageDataUrl]);

  function patch(partial: Partial<ProposalDraft>) {
    setDraft((current) => withContractPrice({ ...current, ...partial }));
  }

  function patchRoofUpsells(partial: Partial<RoofUpsells>) {
    setDraft((current) => ({ ...current, roofUpsells: { ...roofUpsellsFor(current), ...partial } }));
  }

  function patchEquipment(partial: Partial<ProposalDraft>) {
    setDraft((current) => syncEquipment({ ...current, ...partial }));
  }

  function patchBattery(id: BatteryBrandId, partial: Partial<ProposalDraft["batteryOffers"][BatteryBrandId]>) {
    setDraft((current) => {
      const batteryOffers = { ...(current.batteryOffers ?? emptyBatteryOffers()) };
      batteryOffers[id] = { ...batteryOffers[id], ...partial };
      return withContractPrice({ ...current, includeBattery: true, batteryOffers });
    });
  }

  async function onMeasureRoof() {
    setMeasuring(true);
    setStatus("Measuring the roof…");
    try {
      const roof = await measureRoof({ data: { address: draft.address, zip: draft.zip } });
      patch({ ...roof, includeRoof: true });
      setStatus(`Roof measured. ${roof.wholeRoofSqFt.toLocaleString()} sq ft across ${roof.segmentCount} planes.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not measure that roof.");
    } finally {
      setMeasuring(false);
    }
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    setStatus("Reading Aurora export…");
    try {
      const imageDataUrl = await fileToDesignUrl(file);
      patch({ imageDataUrl, imageSource: "aurora" });
      setStatus("This proposal now has its own Aurora image.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not use that image.");
    }
  }

  function openSaved(item: SavedProposal) {
    const next = { ...blankDraft(), ...item };
    if (!item.imageSource && item.imageDataUrl) next.imageSource = "aurora";
    setDraft(syncEquipment(next));
    setPage("proposal");
  }

  function applyUtility(current: ProposalDraft, choice: UtilityChoice, options: UtilityChoice[]) {
    const annualUsageKwh = current.annualUsageKwh ?? 0;
    const utilityRate = choice.ratePerKwh;
    const monthly = monthlyBillFromUsage(annualUsageKwh, utilityRate);
    return {
      ...current,
      utilityOptions: options,
      utilityId: choice.id,
      utilityName: choice.name,
      utilityRate,
      monthlyBill: monthly ?? current.monthlyBill,
    };
  }

  function onNexusXml(xml: string) {
    setNexusXml(xml);
    if (!xml.includes("</project>") && !xml.includes("</Project>")) return;
    try {
      const imported = parseSolarNexusProject(xml);
      setDraft((current) => withContractPrice(applySolarNexusImport(current, imported)));
      setStatus(solarNexusStatus(imported));
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not read that XML.");
    }
  }

  async function onLookupUtility() {
    setLookingUp(true);
    setStatus("Looking up utilities for that zip…");
    try {
      const result = await lookupUtility({ data: { zip: draft.zip } });
      const options = result.utilities;
      const selected = options[0];
      if (!selected) throw new Error("NREL did not return a utility for that zip.");
      setDraft((current) => {
        const next = applyUtility({ ...current, zip: draft.zip, state: result.state }, selected, options);
        return { ...next, monthlyRec: monthlySrec(result.state, next.yearOneKwh) };
      });
      const count = `${options.length} ${options.length === 1 ? "utility" : "utilities"}`;
      const rate =
        selected.ratePerKwh == null ? "No rate came back." : `Rate ${utilityRateLabel(selected.ratePerKwh)}.`;
      setStatus(`${count}. ${selected.name}. ${result.state}. ${rate}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Utility lookup failed.");
    } finally {
      setLookingUp(false);
    }
  }

  async function onSave() {
    const id = draft.id === "draft" ? crypto.randomUUID() : draft.id;
    const next = { ...draft, id };
    const row = await saveProposal(next);
    setDraft(next);
    setSaved((list) => [row, ...list.filter((item) => item.id !== row.id)]);
    setStatus(`Saved ${next.clientName || "proposal"} with its Aurora image.`);
  }

  async function onPublish() {
    setPublishing(true);
    setStatus("Saving the proposal link…");
    try {
      const result = await publishProposal({ data: { ...draft, shareId: null } });
      setComposer({
        result,
        customerName: draft.clientName,
        customerEmail: draft.clientEmail,
        preparedBy: draft.preparedBy,
      });
      setStatus("Proposal link is ready.");
    } catch (error) {
      setComposer(null);
      setStatus(error instanceof Error && error.message ? error.message : "Could not save the proposal link.");
    } finally {
      setPublishing(false);
    }
  }

  async function onDelete(id: string) {
    await deleteProposal(id);
    setSaved((list) => list.filter((item) => item.id !== id));
    if (draft.id === id) setDraft(blankDraft());
  }

  return (
    <div className="min-h-screen bg-paper">
      <header className="no-print border-b border-line bg-panel text-panel-fg">
        <div className="mx-auto flex max-w-[90rem] items-center justify-between gap-4 px-4 py-4">
          <div className="flex items-center gap-3">
            <img src="/logo-mark.png" alt="" className="h-12 w-auto" />
            <div>
              <p className="font-display text-lg font-semibold tracking-wide">
                PUBLIC SERVICE <span className="text-accent">SOLAR</span>
              </p>
              <p className="text-sm text-panel-muted">
                {page === "intake" ? "Intake · one job, one proposal" : "Proposal · same job, nothing re-entered"}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {page === "proposal" ? (
              <button
                type="button"
                onClick={() => setPage("intake")}
                className="rounded-lg border border-white/15 px-3 py-2 text-sm"
              >
                Back
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setDraft(syncEquipment(blankDraft()));
                  setPage("intake");
                  setComposer(null);
                  setStatus("New proposal. Drop a fresh Aurora export.");
                }}
                className="rounded-lg border border-white/15 px-3 py-2 text-sm"
              >
                New
              </button>
            )}
            <button
              type="button"
              onClick={() => void onSave()}
              className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-sm"
            >
              <Save className="size-4" />
              Save
            </button>
            {page === "proposal" ? (
              <>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-2 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-ink"
                >
                  <Printer className="size-4" />
                  Print
                </button>
                <button
                  type="button"
                  disabled={publishing}
                  onClick={() => void onPublish()}
                  className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-sm font-semibold disabled:opacity-60"
                >
                  <Send className="size-4" />
                  {publishing ? "Saving…" : "Send"}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setPage("proposal")}
                className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-ink"
              >
                Generate
              </button>
            )}
          </div>
        </div>
      </header>

      {page === "proposal" ? (
        <div className="mx-auto max-w-[90rem] px-4 py-6">
          {status ? <p className="no-print mb-4 text-sm text-muted">{status}</p> : null}
          <ProposalDocument draft={draft} />
        </div>
      ) : (
      <div className="proposal-layout mx-auto grid max-w-6xl gap-6 px-4 py-6 lg:grid-cols-2">
        <aside className="no-print min-w-0 space-y-5 lg:col-span-2 lg:grid lg:grid-cols-2 lg:gap-6 lg:space-y-0">
          <section className="space-y-3 rounded-card border border-line bg-card p-4 lg:col-span-2">
            <h2 className="font-display text-lg font-semibold">This proposal</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={proposalIncludesSolar(draft)}
                  onChange={() => patch({ includeSolar: !proposalIncludesSolar(draft) })}
                />
                Solar
              </label>
              <label className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={proposalIncludesRoof(draft)}
                  onChange={() => patch({ includeRoof: !proposalIncludesRoof(draft) })}
                />
                Add Roof Shingle System
              </label>
              <label className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={proposalIncludesBattery(draft)}
                  onChange={() => patch({ includeBattery: !proposalIncludesBattery(draft) })}
                />
                Battery
              </label>
            </div>
            <p className="text-xs text-muted">
              Leave Solar unchecked to send a roof-only or battery-only proposal. Leave Battery unchecked to hide it.
            </p>
          </section>
          <section className="rounded-card border border-line bg-card p-4">
            <h2 className="font-display text-lg font-semibold">House image</h2>
            <p className="mt-1 text-sm text-muted">
              Google’s satellite image of the address is used until you drop an Aurora CAD export.
            </p>
            <label
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                void onFile(event.dataTransfer.files[0]);
              }}
              className={`mt-3 flex cursor-pointer flex-col items-center gap-2 rounded-card border border-dashed p-3 text-center ${
                dragging ? "border-accent bg-paper" : "border-line"
              }`}
            >
              <img
                src={designSrc(draft)}
                alt=""
                className="h-36 w-full rounded-lg object-cover"
              />
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-accent">
                <ImagePlus className="size-4" />
                {draft.imageSource === "aurora" ? "Replace Aurora image" : "Replace with Aurora image"}
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={(event) => void onFile(event.target.files?.[0])}
              />
            </label>
            {draft.imageSource === "aurora" ? (
              <button
                type="button"
                className="mt-2 text-sm text-muted underline"
                onClick={() => patch({ imageDataUrl: null, imageSource: "" })}
              >
                Use the Google image of this address
              </button>
            ) : draft.imageSource === "google" ? (
              <p className="mt-2 text-xs text-muted">Showing the Google image for this address.</p>
            ) : null}
          </section>

          <section className="space-y-3 rounded-card border border-line bg-card p-4">
            <h2 className="font-display text-lg font-semibold">Customer & site</h2>
            <label className="block text-sm font-medium">
              Solar Nexus XML
              <textarea
                value={nexusXml}
                onChange={(event) => onNexusXml(event.target.value)}
                rows={5}
                placeholder="Paste the Solar Nexus project export"
                className="mt-1 w-full rounded-lg border border-line bg-card px-3 py-2 font-normal placeholder:text-muted"
              />
            </label>
            <p className="text-xs text-muted">
              Paste fills the fields below. Jobs without an export can be typed in by hand.
            </p>
            <Field
              label="Client name"
              value={draft.clientName}
              placeholder="Client name"
              onChange={(clientName) => patch({ clientName })}
            />
            <Field
              label="Phone"
              value={draft.clientPhone}
              placeholder="Phone"
              onChange={(clientPhone) => patch({ clientPhone })}
            />
            <Field
              label="Email"
              value={draft.clientEmail}
              placeholder="Email"
              onChange={(clientEmail) => patch({ clientEmail })}
            />
            <Field
              label="Address"
              value={draft.address}
              placeholder="Address"
              onChange={(address) => patch({ address })}
            />
            <Field label="Zip" value={draft.zip ?? ""} placeholder="Zip" onChange={(zip) => patch({ zip })} />
            <Field
              label="Description"
              value={draft.projectDescription ?? ""}
              placeholder="Description"
              onChange={(projectDescription) => patch({ projectDescription })}
            />
            <button
              type="button"
              onClick={() => void onLookupUtility()}
              disabled={lookingUp || !/^\d{5}(-\d{4})?$/.test((draft.zip ?? "").trim())}
              className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-ink disabled:opacity-50"
            >
              {lookingUp ? "Looking up…" : "Look up utilities"}
            </button>
            <label className="block text-sm font-medium">
              Utility
              <select
                value={draft.utilityId ?? ""}
                onChange={(event) => {
                  const options = draft.utilityOptions ?? [];
                  const choice = options.find((item) => item.id === event.target.value);
                  if (!choice) return;
                  setDraft((current) => applyUtility(current, choice, options));
                }}
                disabled={(draft.utilityOptions ?? []).length === 0}
                className="mt-1 w-full rounded-lg border border-line bg-card px-3 py-2 font-normal disabled:opacity-60"
              >
                {(draft.utilityOptions ?? []).length === 0 && <option value="">Look up a zip first</option>}
                {(draft.utilityOptions ?? []).map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <Num
              label="Utility rate (¢/kWh)"
              value={draft.utilityRate == null ? 0 : draft.utilityRate * 100}
              step="0.01"
              onChange={(cents) =>
                setDraft((current) => {
                  const utilityRate = cents > 0 ? cents / 100 : null;
                  const monthly = monthlyBillFromUsage(current.annualUsageKwh ?? 0, utilityRate);
                  return { ...current, utilityRate, monthlyBill: monthly ?? current.monthlyBill };
                })
              }
              hint={
                draft.utilityRate == null
                  ? "Look up the zip to fill this from the utility API."
                  : "Filled from the utility lookup. Change it if the bill rate is different."
              }
            />
            <Num
              label="Current annual usage (kWh)"
              value={draft.annualUsageKwh ?? 0}
              onChange={(annualUsageKwh) =>
                setDraft((current) => {
                  const monthly = monthlyBillFromUsage(annualUsageKwh, current.utilityRate);
                  return { ...current, annualUsageKwh, monthlyBill: monthly ?? current.monthlyBill };
                })
              }
              hint="The customer's usage for the last year, from the utility bill."
            />
            <p className="text-xs font-normal text-muted">
              {draft.utilityRate != null
                ? `Monthly bill ${money(monthlyBillFromUsage(draft.annualUsageKwh ?? 0, draft.utilityRate) ?? draft.monthlyBill)} = ${(draft.annualUsageKwh ?? 0).toLocaleString()} kWh × ${utilityRateLabel(draft.utilityRate)} ÷ 12`
                : "Enter the rate and the annual usage. Monthly bill = annual kWh × rate ÷ 12."}
            </p>
            <label className="block text-sm font-medium">
              Date
              <input
                type="date"
                value={dateInputValue(draft.date)}
                onChange={(event) => patch({ date: event.target.value })}
                className="mt-1 w-full rounded-lg border border-line bg-card px-3 py-2 font-normal"
              />
            </label>
            <label className="block text-sm font-medium">
              Prepared by
              <select
                value={draft.preparedBy}
                onChange={(event) => {
                  const preparedBy = event.target.value;
                  patch({ preparedBy, preparedEmail: preparerEmail(preparedBy, draft.preparedEmail) });
                }}
                className="mt-1 w-full rounded-lg border border-line bg-card px-3 py-2 font-normal"
              >
                {!PREPARERS.some((person) => person.name === draft.preparedBy) && draft.preparedBy && (
                  <option value={draft.preparedBy}>{draft.preparedBy}</option>
                )}
                {PREPARERS.map((person) => (
                  <option key={person.name} value={person.name}>
                    {person.name}
                  </option>
                ))}
              </select>
              <span className="mt-1 block text-xs font-normal text-muted">
                {preparerEmail(draft.preparedBy, draft.preparedEmail)}
              </span>
            </label>
          </section>

          {proposalIncludesRoof(draft) && (
            <section className="space-y-3 rounded-card border border-line bg-card p-4 lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-lg font-semibold">Roof shingle system</h2>
                <button
                  type="button"
                  disabled={measuring}
                  onClick={() => void onMeasureRoof()}
                  className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-ink disabled:opacity-60"
                >
                  {measuring ? "Measuring…" : "Measure roof"}
                </button>
              </div>
              <p className="text-xs text-muted">
                Uses the same Google Solar endpoint as the calculator. A square is 100 sq ft, plus {draft.roofWastePercent}% waste.
              </p>
              <div className="grid gap-3 sm:grid-cols-4">
                <label className="block text-sm font-medium">
                  Whole roof (sq ft)
                  <input
                    readOnly
                    value={Math.round(wholeRoofSqFt(draft)).toLocaleString()}
                    className="mt-1 w-full rounded-lg border border-line bg-paper px-3 py-2 font-normal text-ink"
                  />
                  <span className="mt-1 block text-xs font-normal text-muted">Sloped + flat / under 15°</span>
                </label>
                <Num label="Sloped area (sq ft)" value={draft.slopedAreaSqFt} onChange={(slopedAreaSqFt) => patch({ slopedAreaSqFt })} />
                <Num label="Flat area (sq ft)" value={draft.flatSqFt} onChange={(flatSqFt) => patch({ flatSqFt })} />
                <Num label="Roof planes" value={draft.segmentCount} onChange={(segmentCount) => patch({ segmentCount })} />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <Num label="Price per square ($)" value={draft.roofPricePerSq} step="1" onChange={(roofPricePerSq) => patch({ roofPricePerSq })} />
                <Num label="Waste (%)" value={draft.roofWastePercent} step="1" onChange={(roofWastePercent) => patch({ roofWastePercent })} />
                <Num label="Flat adder ($/square)" value={draft.flatRoofAdderPerSq} step="1" onChange={(flatRoofAdderPerSq) => patch({ flatRoofAdderPerSq })} />
              </div>
              <label className="flex items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={draft.includeRoofDumpster !== false}
                  onChange={(event) => patch({ includeRoofDumpster: event.target.checked })}
                />
                Include dumpster rental
              </label>
              <Num
                label={draft.includeRoofDumpster !== false ? "Dumpster ($)" : "Dumpster credit if the customer orders it ($)"}
                value={draft.roofDumpsterPrice}
                step="1"
                onChange={(roofDumpsterPrice) => patch({ roofDumpsterPrice })}
                hint={draft.includeRoofDumpster !== false ? undefined : "Contract only. Not added to the roof total."}
              />
              <RoofUpsellFields upsells={roofUpsellsFor(draft)} onChange={patchRoofUpsells} />
              <p className="text-sm font-semibold">Roof total {money(quoteRoof(draft).total)}</p>
            </section>
          )}

          {proposalIncludesBattery(draft) && (
            <section className="space-y-3 rounded-card border border-line bg-card p-4 lg:col-span-2">
              <h2 className="font-display text-lg font-semibold">Battery</h2>
              <p className="text-xs text-muted">Check the brands to show. Uncheck Battery above to hide this from the customer.</p>
              <div className="grid gap-3 lg:grid-cols-3">
                {BATTERY_BRANDS.map((brand) => {
                  const offer = (draft.batteryOffers ?? emptyBatteryOffers())[brand.id];
                  return (
                    <div key={brand.id} className="space-y-3 rounded-lg border border-line p-3">
                      <label className="flex items-center gap-2 text-sm font-semibold">
                        <input
                          type="checkbox"
                          checked={offer.selected}
                          onChange={(event) => patchBattery(brand.id, { selected: event.target.checked })}
                        />
                        {brand.label}
                      </label>
                      <p className="text-xs text-muted">{brand.model}</p>
                      <Num
                        label="Batteries"
                        value={batteryCountFor(brand, offer)}
                        step="1"
                        onChange={(count) => patchBattery(brand.id, batteryCountPatch(brand, offer, count))}
                      />
                      <p className="text-xs text-muted">
                        {brand.defaultKwh} kWh each · {batterySized(brand, batteryCountFor(brand, offer)).capacityKwh} kWh
                      </p>
                      <Num
                        label="First battery price ($)"
                        value={offer.price}
                        step="0.01"
                        onChange={(price) => patchBattery(brand.id, { price })}
                      />
                      <Num
                        label="Each additional battery price ($)"
                        value={batteryAdditionalPrice(offer)}
                        step="0.01"
                        onChange={(additionalPrice) => patchBattery(brand.id, { additionalPrice })}
                        hint={
                          isLegacyBatteryOffer(offer)
                            ? "Saved with one price for all batteries, so the first price is kept as the total. To switch to first plus additional pricing, set the first price to one battery and edit this."
                            : undefined
                        }
                      />
                      {offer.selected && (
                        <p className="text-sm font-semibold" data-testid={"battery-card-total-" + brand.id}>
                          Battery total {money(batteryOfferTotal(brand, offer) + batteryAddOnDollars(draft, brand.id))}
                        </p>
                      )}
                      {brand.id === "tesla" && offer.selected && (
                        <>
                          <label className="flex items-center gap-2 text-sm font-medium">
                            <input
                              type="checkbox"
                              checked={draft.teslaExpansionPack ?? false}
                              onChange={(event) =>
                                patch({
                                  teslaExpansionPack: event.target.checked,
                                  teslaExpansionPackPrice: draft.teslaExpansionPackPrice || 9000,
                                })
                              }
                            />
                            Expansion Pack
                          </label>
                          {draft.teslaExpansionPack && (
                            <Num
                              label="Expansion Pack ($)"
                              value={draft.teslaExpansionPackPrice ?? 9000}
                              step="0.01"
                              onChange={(teslaExpansionPackPrice) => patch({ teslaExpansionPackPrice })}
                            />
                          )}
                        </>
                      )}
                      {brand.id === "franklin" && offer.selected && (
                        <>
                          <label className="flex items-center gap-2 text-sm font-medium">
                            <input
                              type="checkbox"
                              checked={draft.generatorSmartModule ?? false}
                              onChange={(event) => patch({ generatorSmartModule: event.target.checked })}
                            />
                            Generator Smart Module
                          </label>
                          {draft.generatorSmartModule && (
                            <Num
                              label="Generator Smart Module ($)"
                              value={draft.generatorSmartModulePrice ?? 0}
                              step="0.01"
                              onChange={(generatorSmartModulePrice) => patch({ generatorSmartModulePrice })}
                            />
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {proposalIncludesSolar(draft) && (
          <>
          <section className="space-y-3 rounded-card border border-line bg-card p-4">
            <h2 className="font-display text-lg font-semibold">System</h2>
            <Num label="Module count" value={draft.moduleCount} onChange={(moduleCount) => patchEquipment({ moduleCount })} />
            <Choice
              label="Panel"
              value={draft.moduleModel}
              groups={equipmentGroups(PANELS)}
              onChange={(moduleModel) => patchEquipment({ moduleModel })}
            />
            <label className="block text-sm font-medium">
              System size (kW)
              <input
                readOnly
                value={draft.systemKw.toFixed(3)}
                className="mt-1 w-full rounded-lg border border-line bg-paper px-3 py-2 font-normal text-ink"
              />
              <span className="mt-1 block text-xs font-normal text-muted">
                {panelWatts(draft.moduleModel) == null
                  ? "Select a panel to calculate size"
                  : `${draft.moduleCount} × ${panelWatts(draft.moduleModel)} W`}
              </span>
            </label>
            <Num
              label="Year-one production (kWh)"
              value={draft.yearOneKwh}
              onChange={(yearOneKwh) =>
                setDraft((current) => ({
                  ...current,
                  yearOneKwh,
                  monthlyRec: monthlySrec(current.state ?? "", yearOneKwh),
                }))
              }
            />
            <Choice
              label="Inverter"
              value={draft.inverterModel}
              groups={equipmentGroups(INVERTERS)}
              onChange={(inverterModel) => patchEquipment({ inverterModel })}
            />
            <Num
              label="Inverter count"
              value={draft.inverterCount}
              onChange={(inverterCount) => patchEquipment({ inverterCount })}
              disabled={isEnphaseInverter(draft.inverterModel)}
              hint={isEnphaseInverter(draft.inverterModel) ? "Matches the panel count" : undefined}
            />
            {!proposalIncludesBattery(draft) && (
            <>
            <Choice
              label="Battery"
              value={draft.batteryModel ?? ""}
              groups={equipmentGroups(BATTERIES)}
              allowEmpty
              emptyLabel="None"
              onChange={(batteryModel) =>
                setDraft((current) =>
                  withContractPrice({
                    ...current,
                    batteryModel,
                    batteryCount: batteryModel ? Math.max(1, current.batteryCount || 1) : 0,
                    generatorSmartModule: isFranklinBattery(batteryModel) ? current.generatorSmartModule : false,
                  }),
                )
              }
            />
            {(draft.batteryModel ?? "") !== "" && (
              <>
                <Num
                  label="Battery count"
                  value={draft.batteryCount || 1}
                  onChange={(batteryCount) => patch({ batteryCount })}
                />
                <Num
                  label="Battery cost ($)"
                  value={draft.batteryPrice ?? 0}
                  step="0.01"
                  onChange={(batteryPrice) => patch({ batteryPrice })}
                />
              </>
            )}
            {isFranklinBattery(draft.batteryModel ?? "") && (
              <>
                <label className="flex items-center gap-2 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={draft.generatorSmartModule ?? false}
                    onChange={(event) => patch({ generatorSmartModule: event.target.checked })}
                  />
                  Generator Smart Module
                </label>
                {draft.generatorSmartModule && (
                  <Num
                    label="Generator Smart Module ($)"
                    value={draft.generatorSmartModulePrice ?? 0}
                    step="0.01"
                    onChange={(generatorSmartModulePrice) => patch({ generatorSmartModulePrice })}
                  />
                )}
              </>
            )}
            </>
            )}
            <Choice
              label="EV charger"
              value={draft.evChargerModel ?? ""}
              groups={equipmentGroups(EV_CHARGERS)}
              allowEmpty
              emptyLabel="None"
              onChange={(evChargerModel) =>
                patch({
                  evChargerModel,
                  evChargerCount: evChargerModel ? Math.max(1, draft.evChargerCount || 1) : 0,
                })
              }
            />
            {(draft.evChargerModel ?? "") !== "" && (
              <Num
                label="EV charger count"
                value={draft.evChargerCount || 1}
                onChange={(evChargerCount) => patch({ evChargerCount })}
              />
            )}
          </section>

          <section className="space-y-3 rounded-card border border-line bg-card p-4 lg:col-span-2">
            <h2 className="font-display text-lg font-semibold">Numbers</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              {(
                [
                  ["cash", "Cash"],
                  ["ownership", "Credit Human loan"],
                  ["propel", "Prepaid ESA"],
                ] as const
              ).map(([id, label]) => {
                const offers = financeOffers(draft);
                return (
                  <label key={id} className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm font-medium">
                    <input
                      type="checkbox"
                      checked={offers[id]}
                      onChange={() => {
                        const next = { ...financeOffers(draft), [id]: !offers[id] };
                        patch({ offers: next });
                      }}
                    />
                    {label}
                  </label>
                );
              })}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Num
                label="Cash & loan price ($/W)"
                value={draft.cashLoanPricePerWatt ?? draft.pricePerWatt ?? 0}
                step="0.01"
                onChange={(cashLoanPricePerWatt) =>
                  patch({ cashLoanPricePerWatt, pricePerWatt: cashLoanPricePerWatt, priceMode: "perWatt" })
                }
                hint={`${draft.systemKw.toFixed(3)} kW × $${(draft.cashLoanPricePerWatt ?? draft.pricePerWatt ?? 0).toFixed(2)}/W = ${money(optionContractPrice({ ...draft, cashLoanPricePerWatt: draft.cashLoanPricePerWatt ?? draft.pricePerWatt ?? 0 }, "cash"))}`}
              />
              <Num
                label="Prepaid ESA price ($/W)"
                value={draft.esaPricePerWatt ?? draft.pricePerWatt ?? 0}
                step="0.01"
                onChange={(esaPricePerWatt) => patch({ esaPricePerWatt })}
                hint={`${draft.systemKw.toFixed(3)} kW × $${(draft.esaPricePerWatt ?? draft.pricePerWatt ?? 0).toFixed(2)}/W = ${money(optionContractPrice(draft, "propel"))}`}
              />
            </div>
            <p className="text-xs text-muted">Cash and the Credit Human loan share the first price. The prepaid ESA uses the second.</p>
            <div className="space-y-3 rounded-lg border border-line p-3">
              <h3 className="text-sm font-semibold">Adders</h3>
              {ADDERS.map((adder) => (
                <Num
                  key={adder.id}
                  label={`${adder.label} ($)`}
                  value={draft.adders?.[adder.id] ?? 0}
                  step="0.01"
                  onChange={(amount) =>
                    setDraft((current) =>
                      withContractPrice({
                        ...current,
                        adders: { ...(current.adders ?? emptyAdders()), [adder.id]: amount },
                      }),
                    )
                  }
                />
              ))}
            </div>
            <Num label="Remaining bill with solar ($)" value={draft.remainingBill} onChange={(remainingBill) => patch({ remainingBill })} step="0.01" />
            <label className="block text-sm font-medium">
              State
              <select
                value={draft.state ?? "PA"}
                onChange={(event) => {
                  const state = event.target.value;
                  setDraft((current) => ({
                    ...current,
                    state,
                    monthlyRec: monthlySrec(state, current.yearOneKwh),
                  }));
                }}
                className="mt-1 w-full rounded-lg border border-line bg-card px-3 py-2 font-normal"
              >
                {!["NJ", "PA", "FL"].includes(draft.state ?? "") && draft.state && (
                  <option value={draft.state}>{draft.state}</option>
                )}
                <option value="NJ">New Jersey</option>
                <option value="PA">Pennsylvania</option>
                <option value="FL">Florida</option>
              </select>
            </label>
            <label className="block text-sm font-medium">
              Monthly SREC
              <input
                readOnly
                value={money(draft.monthlyRec)}
                className="mt-1 w-full rounded-lg border border-line bg-paper px-3 py-2 font-normal text-ink"
              />
              <span className="mt-1 block text-xs font-normal text-muted">{srecCaption(draft.state ?? "")}</span>
            </label>
            {(financeOffers(draft).ownership || financeOffers(draft).propel) && (
              <>
                <div className="flex flex-wrap gap-2">
                  {RATES.map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => patch({ apr: rate, paymentOverride: "" })}
                      className={`rounded-full px-3 py-1 text-sm ${
                        draft.apr === rate ? "bg-accent text-accent-ink" : "bg-paper text-ink"
                      }`}
                    >
                      {rate.toFixed(2)}%
                    </button>
                  ))}
                </div>
                <Num label="APR (%)" value={draft.apr} onChange={(apr) => patch({ apr, paymentOverride: "" })} step="0.01" />
                {financeOffers(draft).ownership ? (
                  <p className="text-xs text-muted">Credit Human is a 20-year loan.</p>
                ) : null}
                {financeOffers(draft).propel ? (
                  <Num label="Propel term (years)" value={draft.termYears} onChange={(termYears) => patch({ termYears })} step="0.5" />
                ) : null}
                <Field
                  label="Manual monthly payment (optional)"
                  value={draft.paymentOverride}
                  onChange={(paymentOverride) => patch({ paymentOverride })}
                />
              </>
            )}
          </section>
          </>
          )}

          <section className="rounded-card border border-line bg-card p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold">Saved proposals</h2>
              <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1 text-sm font-semibold text-accent">
                <Printer className="size-4" />
                Print
              </button>
            </div>
            <p className="mt-2 text-xs text-muted">
              The web address at the bottom is added by the browser. In the print window, turn off Headers and footers to remove it.
            </p>
            {status && <p className="mt-2 text-sm text-muted">{status}</p>}
            <ul className="mt-3 space-y-2">
              {saved.length === 0 && <li className="text-sm text-muted">Nothing saved yet. Each save keeps its own image.</li>}
              {saved.map((item) => (
                <li key={item.id} className="flex items-center gap-2 rounded-lg border border-line p-2">
                  <button type="button" onClick={() => openSaved(item)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                    <img src={designSrc(item)} alt="" className="size-12 rounded-md object-cover" />
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{item.clientName || "Untitled"}</span>
                      <span className="block truncate text-xs text-muted">{item.address}</span>
                    </span>
                  </button>
                  <button type="button" aria-label={`Delete ${item.clientName}`} onClick={() => void onDelete(item.id)} className="p-2 text-muted">
                    <Trash2 className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
          <AgreementSnapshot draft={draft} />
          <ContractPanel draft={draft} />
          <TileImageSettings />
          <div className="lg:col-span-2">
            <button
              type="button"
              onClick={() => setPage("proposal")}
              className="w-full rounded-lg bg-accent px-4 py-3 text-sm font-semibold text-accent-ink"
            >
              Generate proposal
            </button>
          </div>
        </aside>
      </div>
      )}
      {composer ? (
        <ProposalSendDialog
          result={composer.result}
          initialName={composer.customerName}
          initialEmail={composer.customerEmail}
          preparedBy={composer.preparedBy}
          onClose={() => setComposer(null)}
        />
      ) : null}
    </div>
  );
}

/** Contract-only roof offers. Off means the sentence is left out of the contract. */
function RoofUpsellFields({ upsells, onChange }: { upsells: RoofUpsells; onChange: (partial: Partial<RoofUpsells>) => void }) {
  const rows: { key: keyof RoofUpsells; priceKey: keyof RoofUpsells; label: string; priceLabel: string; disabled?: boolean }[] = [
    { key: "extraPlywood", priceKey: "plywoodExtraSheetPrice", label: "Extra plywood after 4 sheets", priceLabel: "Per extra sheet ($)" },
    { key: "extraLayer", priceKey: "extraLayerPrice", label: "Extra tear-off layer", priceLabel: "Per extra layer ($)" },
    { key: "velux", priceKey: "veluxPrice", label: "New Velux skylights", priceLabel: "Each installed ($)" },
    { key: "gutters", priceKey: "gutterPricePerLf", label: "New gutters", priceLabel: "Per linear foot ($)" },
    { key: "gutterGuards", priceKey: "gutterGuardPricePerLf", label: "Gutter guards", priceLabel: "Guards per linear foot ($)", disabled: !upsells.gutters },
  ];
  return (
    <div className="space-y-2 rounded-lg border border-line p-3">
      <p className="text-sm font-semibold">Contract roof upsells</p>
      <p className="text-xs text-muted">Offers printed in the contract&apos;s roof section. They do not change the roof price.</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {rows.map((row) => (
          <div key={row.key} className="space-y-1">
            <label className="flex items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                disabled={row.disabled}
                checked={upsells[row.key] === true}
                onChange={(event) =>
                  onChange(
                    row.key === "gutters" && !event.target.checked
                      ? { gutters: false, gutterGuards: false }
                      : ({ [row.key]: event.target.checked } as Partial<RoofUpsells>),
                  )
                }
              />
              {row.label}
            </label>
            {upsells[row.key] === true && (
              <Num
                label={row.priceLabel}
                value={upsells[row.priceKey] as number}
                step="0.01"
                onChange={(value) => onChange({ [row.priceKey]: value } as Partial<RoofUpsells>)}
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function AgreementSnapshot({ draft }: { draft: ProposalDraft }) {
  const equipment = [
    `${draft.moduleCount}× ${draft.moduleModel}`,
    `${draft.inverterCount}× ${draft.inverterModel}`,
    draft.batteryModel ? `${draft.batteryCount || 1}× ${draft.batteryModel}` : "",
    draft.evChargerModel ? `${draft.evChargerCount || 1}× ${draft.evChargerModel}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const rows: [string, string][] = [
    ["Customer", draft.clientName],
    ["Site", draft.address],
    ["System", `${draft.systemKw.toFixed(3)} kW DC · ${draft.yearOneKwh.toLocaleString()} kWh year one`],
    ["Equipment", equipment],
    ["Cash & loan", money(optionContractPrice(draft, "cash"))],
    ["Prepaid ESA", money(optionContractPrice(draft, "propel"))],
    ["Options", selectedProducts(draft).map((product) => productTitle(product)).join(", ") || "None"],
    ["Prepared", `${draft.preparedBy} · ${formatProposalDate(draft.date)}`],
  ];
  return (
    <section className="no-print rounded-card border border-line bg-card p-4 lg:col-span-2">
      <h2 className="font-display text-lg font-semibold">Agreement snapshot</h2>
      <p className="mt-1 text-sm text-muted">Internal only. This does not appear on the customer proposal.</p>
      <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
        {rows.map(([label, value]) => (
          <div key={label} className="rounded-lg border border-line px-3 py-2">
            <dt className="text-xs tracking-wide text-muted uppercase">{label}</dt>
            <dd className="font-medium">{value || "—"}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Choice({
  label,
  value,
  groups,
  onChange,
  allowEmpty = false,
  emptyLabel = "None",
}: {
  label: string;
  value: string;
  groups: { manufacturer: string; models: string[] }[];
  onChange: (value: string) => void;
  allowEmpty?: boolean;
  emptyLabel?: string;
}) {
  const known = groups.some((group) => group.models.includes(value));
  return (
    <label className="block text-sm font-medium">
      {label}
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 w-full rounded-lg border border-line bg-card px-3 py-2 font-normal"
      >
        {allowEmpty && <option value="">{emptyLabel}</option>}
        {!known && value && <option value={value}>{value}</option>}
        {groups.map((group) => (
          <optgroup key={group.manufacturer} label={group.manufacturer}>
            {group.models.map((model) => (
              <option key={model} value={model}>
                {model.replace(`${group.manufacturer} `, "")}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="block text-sm font-medium">
      {label}
      <input
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 w-full rounded-lg border border-line bg-card px-3 py-2 font-normal placeholder:text-muted"
      />
    </label>
  );
}

function Num({
  label,
  value,
  onChange,
  step = "1",
  disabled = false,
  hint,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  step?: string;
  disabled?: boolean;
  hint?: string;
}) {
  return (
    <label className="block text-sm font-medium">
      {label}
      <input
        type="number"
        step={step}
        disabled={disabled}
        value={Number.isFinite(value) ? Number(value.toFixed(4)) : 0}
        onChange={(event) => onChange(event.target.value === "" ? 0 : Number(event.target.value))}
        className="mt-1 w-full rounded-lg border border-line bg-card px-3 py-2 font-normal disabled:bg-paper disabled:text-ink"
      />
      {hint && <span className="mt-1 block text-xs font-normal text-muted">{hint}</span>}
    </label>
  );
}
