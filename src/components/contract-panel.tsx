import { useEffect, useMemo, useState } from "react";
import { FileText } from "lucide-react";
import { BATTERY_BRANDS, money, proposalIncludesBattery, type BatteryBrandId, type ProposalDraft } from "@/lib/proposal-model";
import {
  CONTRACT_BATTERY_COUNTS,
  MILESTONE_DEFAULTS,
  defaultContractOptions,
  planContract,
  type ContractFinance,
  type ContractOptions,
} from "@/lib/contract/contract-plan";

const FINANCE_LABELS: Record<ContractFinance, string> = {
  cash: "Cash",
  loan: "Loan (Credit Human)",
  esa: "Prepaid ESA (PROPEL)",
};

const selectClass = "mt-1 w-full rounded-lg border border-line bg-card px-3 py-2 font-normal";

function fileName(clientName: string): string {
  const safe = clientName.replace(/[^A-Za-z0-9 ]+/g, "").trim().replace(/\s+/g, " ");
  return "PSS Contract" + (safe ? " " + safe : "") + ".pdf";
}

/** Internal only. Builds the NJ or PA installation agreement PDF from this proposal. Nothing is sent. */
export function ContractPanel({ draft }: { draft: ProposalDraft }) {
  const [options, setOptions] = useState<ContractOptions>(() => defaultContractOptions(draft));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  // A different saved proposal starts from its own settings.
  useEffect(() => {
    setOptions(defaultContractOptions(draft));
    setMessage("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.id]);

  const result = useMemo(() => planContract(draft, options), [draft, options]);
  const set = (partial: Partial<ContractOptions>) => setOptions((current) => ({ ...current, ...partial }));

  async function onGenerate() {
    if (!result.ok) return;
    setBusy(true);
    setMessage("");
    try {
      const [{ renderContractPdf }, { loadContractTemplate }] = await Promise.all([
        import("@/lib/contract/contract-pdf"),
        import("@/lib/contract/contract-templates"),
      ]);
      const bytes = await renderContractPdf(result.plan, await loadContractTemplate(result.plan.state));
      const blob = new Blob([bytes as BlobPart], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName(draft.clientName);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setMessage("Contract downloaded. Review it before sending it for signature.");
    } catch (error) {
      setMessage("The contract could not be built: " + (error instanceof Error ? error.message : String(error)));
    } finally {
      setBusy(false);
    }
  }

  const batteryOn = proposalIncludesBattery(draft);

  return (
    <section className="no-print space-y-3 rounded-card border border-line bg-card p-4 lg:col-span-2">
      <h2 className="font-display text-lg font-semibold">Contract</h2>
      <p className="text-sm text-muted">Internal only. Builds the installation agreement PDF from this proposal. Nothing is emailed.</p>
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <label className="block text-sm font-medium">
          State
          <select
            value={options.state}
            onChange={(event) => {
              const state = event.target.value as ContractOptions["state"];
              set({ state, ...(state ? MILESTONE_DEFAULTS[state] : {}) });
            }}
            className={selectClass}
          >
            <option value="">Pick one</option>
            <option value="NJ">NJ</option>
            <option value="PA">PA</option>
          </select>
        </label>
        <label className="block text-sm font-medium">
          Finance
          <select value={options.finance} onChange={(event) => set({ finance: event.target.value as ContractFinance })} className={selectClass}>
            {(Object.keys(FINANCE_LABELS) as ContractFinance[]).map((finance) => (
              <option key={finance} value={finance}>
                {FINANCE_LABELS[finance]}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium">
          Battery
          <select
            value={options.batteryBrand ?? ""}
            disabled={!batteryOn}
            onChange={(event) => set({ batteryBrand: (event.target.value || null) as BatteryBrandId | null })}
            className={selectClass}
          >
            <option value="">None</option>
            {BATTERY_BRANDS.map((brand) => (
              <option key={brand.id} value={brand.id}>
                {brand.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium">
          Batteries
          <select
            value={options.batteryCount}
            disabled={!options.batteryBrand}
            onChange={(event) => set({ batteryCount: Number(event.target.value) })}
            className={selectClass}
          >
            {CONTRACT_BATTERY_COUNTS.map((count) => (
              <option key={count} value={count}>
                {count}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-end gap-2 pb-2 text-sm font-medium">
          <input type="checkbox" checked={options.roof} onChange={(event) => set({ roof: event.target.checked })} />
          Roof
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <ContractNum label="Deposit ($)" value={options.deposit} onChange={(deposit) => set({ deposit })} />
        <ContractNum label="Installation payment ($)" value={options.installationPayment} onChange={(installationPayment) => set({ installationPayment })} />
        <ContractNum label="Inspection payment ($)" value={options.inspectionPayment} onChange={(inspectionPayment) => set({ inspectionPayment })} />
      </div>
      {result.ok ? (
        <div className="space-y-2">
          <table className="w-full text-sm">
            <tbody>
              {result.plan.milestones.map((row, index) => (
                <tr key={row.event} className="border-b border-line">
                  <td className="py-1 pr-2 text-muted">{index + 1}</td>
                  <td className="py-1 pr-2">{row.event}</td>
                  <td className="py-1 text-right font-medium">{money(row.amount)}</td>
                </tr>
              ))}
              <tr>
                <td />
                <td className="py-1 pr-2">Rows total</td>
                <td className="py-1 text-right font-medium">
                  {money(result.plan.milestones.reduce((sum, row) => sum + row.amount, 0))}
                </td>
              </tr>
              <tr>
                <td />
                <td className="py-1 pr-2 font-semibold">Contract total</td>
                <td className="py-1 text-right font-semibold">{money(result.plan.total)}</td>
              </tr>
            </tbody>
          </table>
          {result.plan.warnings.length > 0 && (
            <ul className="list-disc space-y-1 pl-5 text-sm font-semibold text-red-700">
              {result.plan.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          )}
          <ul className="list-disc pl-5 text-xs text-muted">
            {result.plan.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
      ) : (
        <ul className="list-disc space-y-1 pl-5 text-sm text-red-700">
          {result.errors.map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      )}
      <button
        type="button"
        disabled={!result.ok || busy}
        onClick={() => void onGenerate()}
        className="inline-flex items-center gap-2 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-ink disabled:opacity-60"
      >
        <FileText className="size-4" />
        {busy ? "Building contract…" : "Download contract PDF"}
      </button>
      {message && <p className="text-sm text-muted">{message}</p>}
    </section>
  );
}

function ContractNum({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return (
    <label className="block text-sm font-medium">
      {label}
      <input
        type="number"
        step="1"
        value={Number.isFinite(value) ? value : 0}
        onChange={(event) => onChange(event.target.value === "" ? 0 : Number(event.target.value))}
        className="mt-1 w-full rounded-lg border border-line bg-card px-3 py-2 font-normal"
      />
    </label>
  );
}
