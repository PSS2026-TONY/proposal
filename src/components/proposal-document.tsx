import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  batteryOfferDollars,
  compute,
  computeFor,
  designSrc,
  formatProposalDate,
  money,
  monthlyPayment,
  optionContractPrice,
  preparerEmail,
  productTitle,
  proposalIncludesBattery,
  proposalIncludesRoof,
  proposalIncludesSolar,
  selectedBatteryOffers,
  selectedProducts,
  systemComponentRows,
  utilityRateLabel,
  type Product,
  type ProposalDraft,
} from "@/lib/proposal-model";
import { GAF_ROOF_MATERIALS, quoteRoof } from "@/lib/roof-quote";

export function ProposalDocument({ draft }: { draft: ProposalDraft }) {
  const math = compute(draft);
  const src = designSrc(draft);
  const solarOn = proposalIncludesSolar(draft);
  const roofOn = proposalIncludesRoof(draft);
  const batteryOn = proposalIncludesBattery(draft);
  const roofQuote = quoteRoof(draft);
  const mix = [
    { name: "Solar", value: Math.round(math.solarShare) },
    { name: "Utility", value: Math.round(100 - math.solarShare) },
  ];
  const eyebrow = !solarOn && roofOn && !batteryOn
    ? "Roofing"
    : !solarOn && batteryOn && !roofOn
      ? "Battery storage"
      : "Solar energy redefined";
  const headline = !solarOn && roofOn && !batteryOn
    ? "A new GAF Lifetime roof, one clear proposal."
    : !solarOn && batteryOn && !roofOn
      ? "Home battery storage, one clear proposal."
      : solarOn && roofOn && batteryOn
        ? "Solar, storage, and a new roof, one clear proposal."
        : solarOn && roofOn
          ? "Solar and a new roof, one clear proposal."
          : solarOn && batteryOn
            ? "Solar and storage, one clear proposal."
            : roofOn && batteryOn
              ? "A new roof and home battery storage, one clear proposal."
              : "Clean energy, lower bills, one clear proposal.";

  return (
    <article className="proposal-pages mx-auto flex w-full min-w-0 max-w-[11in] flex-col gap-6">
      <section className="proposal-sheet overflow-hidden rounded-card bg-panel text-panel-fg shadow-lg">
        <div className="flex items-center justify-between bg-card px-6 py-4">
          <img src="/logo-lockup.png" alt="Public Service Solar" className="h-16 w-auto" />
          <p className="text-xs tracking-widest text-muted uppercase">{formatProposalDate(draft.date)}</p>
        </div>
        <div className="px-6 pt-10 pb-8">
          <p className="text-xs font-semibold tracking-widest text-accent uppercase">{eyebrow}</p>
          <h1 className="font-display mt-3 max-w-xl text-4xl leading-tight font-semibold">
            {headline}
          </h1>
          <p className="mt-4 inline-flex rounded-full border border-accent px-4 py-2 font-display text-lg">
            Public Service Solar
          </p>
        </div>
        <div className="grid gap-4 border-t border-white/10 px-6 py-5 text-sm sm:grid-cols-3">
          <div>
            <p className="text-xs tracking-widest text-panel-muted uppercase">Prepared for</p>
            <p className="mt-1 font-semibold">{draft.clientName || "Client"}</p>
            <p className="text-panel-muted">{draft.clientPhone}</p>
            <p className="text-panel-muted">{draft.clientEmail}</p>
          </div>
          <div>
            <p className="text-xs tracking-widest text-panel-muted uppercase">Prepared by</p>
            <p className="mt-1 font-semibold">{draft.preparedBy}</p>
            <p className="text-panel-muted">{draft.preparedPhone}</p>
            <p className="text-panel-muted">{preparerEmail(draft.preparedBy, draft.preparedEmail)}</p>
          </div>
          <div>
            <p className="text-xs tracking-widest text-panel-muted uppercase">Project site</p>
            <p className="mt-1">{draft.address || "—"}</p>
            {draft.utilityName ? (
              <p className="mt-1 text-panel-muted">
                {draft.utilityName}
                {draft.utilityRate != null ? ` · ${utilityRateLabel(draft.utilityRate)}` : ""}
              </p>
            ) : null}
            {(draft.annualUsageKwh ?? 0) > 0 && (
              <p className="mt-1 text-panel-muted">
                {draft.annualUsageKwh.toLocaleString()} kWh/year
                {draft.utilityRate != null ? ` × ${utilityRateLabel(draft.utilityRate)}` : ""}
              </p>
            )}
          </div>
        </div>
      </section>

      {solarOn ? (
      <section className="proposal-sheet system-sheet rounded-card border border-line bg-card p-4 shadow-sm">
        <p className="text-xs font-semibold tracking-widest text-accent uppercase">Your solar power system</p>
        <h2 className="font-display mt-1 text-2xl font-semibold">Your custom solar system</h2>
        <div className="system-main mt-2">
          <div className="rounded-card border border-line p-3">
            <h3 className="font-display text-base font-semibold">System components</h3>
            <dl className="mt-1">
              {systemComponentRows(draft).map((row) => (
                <SpecRow key={row.label} label={row.label} qty={row.qty} detail={row.detail} />
              ))}
            </dl>
          </div>
          <figure className="system-figure overflow-hidden rounded-card border border-accent bg-paper">
            <img
              src={src}
              alt={draft.imageSource === "google" ? `Google image of ${draft.address || "the project address"}` : `Aurora design for ${draft.clientName || "this proposal"}`}
              className="system-photo h-56 w-full object-cover"
            />
            <figcaption className="px-2 py-1 text-[11px] leading-tight text-muted">
              {draft.imageSource === "google" ? "Google image of the project address." : "Aurora Design for this proposal only."}
            </figcaption>
          </figure>
        </div>
        <div className="system-grid system-charts mt-2">
          <div className="rounded-card border border-line px-3 pt-2 pb-1">
            <p className="text-sm font-semibold">Post-solar energy mix</p>
            <div className="system-chart h-24">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={mix} dataKey="value" nameKey="name" innerRadius={22} outerRadius={36} stroke="none">
                    <Cell fill="var(--color-accent)" />
                    <Cell fill="var(--color-line)" />
                  </Pie>
                  <Tooltip formatter={(value) => `${value}%`} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <p className="text-center text-xs text-muted">
              Solar {Math.round(math.solarShare)}% · Utility {Math.round(100 - math.solarShare)}%
            </p>
          </div>
          <div className="rounded-card border border-line px-3 pt-2 pb-1">
            <p className="text-sm font-semibold">Solar electricity generated</p>
            <div className="system-chart h-28">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={math.monthlyKwh} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                  <XAxis dataKey="month" tick={{ fontSize: 9 }} interval={0} />
                  <YAxis tick={{ fontSize: 9 }} width={28} />
                  <Tooltip formatter={(value) => [`${value} kWh`, "Estimated"]} />
                  <Bar dataKey="kwh" fill="var(--color-accent)" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </section>
      ) : null}

      {!solarOn && draft.imageDataUrl ? (
        <figure className="proposal-sheet overflow-hidden rounded-card border border-accent bg-paper">
          <img
            src={src}
            alt={draft.imageSource === "google" ? `Google image of ${draft.address || "the project address"}` : "Project image"}
            className="h-64 w-full object-cover"
          />
          <figcaption className="px-3 py-2 text-xs text-muted">
            {draft.imageSource === "google" ? "Google image of the project address." : "Aurora Design for this proposal only."}
          </figcaption>
        </figure>
      ) : null}

      {roofOn ? <RoofSheet draft={draft} quote={roofQuote} separate={solarOn} /> : null}
      {batteryOn ? <BatterySheet draft={draft} includedInSolar={solarOn} /> : null}
      {!solarOn && (roofOn || batteryOn) ? (
        <StandaloneTotal draft={draft} roofTotal={roofOn ? roofQuote.total : 0} />
      ) : null}

      {solarOn ? <FinanceBoard draft={draft} /> : null}

      <ClosingPage />
    </article>
  );
}

function RoofSheet({
  draft,
  quote,
  separate,
}: {
  draft: ProposalDraft;
  quote: ReturnType<typeof quoteRoof>;
  separate: boolean;
}) {
  return (
    <section className="proposal-sheet rounded-card border border-line bg-card p-4 shadow-sm sm:p-6">
      <p className="text-xs font-semibold tracking-widest text-accent uppercase">GAF Lifetime Roofing System</p>
      <h2 className="font-display mt-1 text-2xl font-semibold">Roof shingle system</h2>
      <p className="mt-2 max-w-3xl text-sm text-muted">
        Timberline HDZ, tear-off, and disposal. Measurements come from the same Google Solar imagery as the
        calculator. A site survey confirms the final squares.
      </p>
      <dl className="mt-4 grid gap-2 sm:grid-cols-4">
        <RoofStat label="Whole roof" value={`${Math.round(draft.wholeRoofSqFt).toLocaleString()} sq ft`} />
        <RoofStat label="Sloped" value={`${Math.round(draft.slopedAreaSqFt).toLocaleString()} sq ft`} />
        <RoofStat label="Flat / under 15°" value={`${Math.round(draft.flatSqFt).toLocaleString()} sq ft`} />
        <RoofStat label="Roof planes" value={String(draft.segmentCount)} />
      </dl>
      <ul className="mt-4 grid gap-1 text-sm sm:grid-cols-2">
        {GAF_ROOF_MATERIALS.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <dl className="mt-4 space-y-2 text-sm">
        <div className="flex justify-between gap-4 border-b border-line py-2">
          <dt>
            GAF system · ${draft.roofPricePerSq.toFixed(0)}/square
            {draft.flatSqFt > 0 ? ` · flat +$${draft.flatRoofAdderPerSq.toFixed(0)}/square` : ""}
            {` · ${draft.roofWastePercent}% waste`}
          </dt>
          <dd className="font-semibold tabular-nums">{money(quote.systemAmount)}</dd>
        </div>
        {draft.includeRoofDumpster ? (
          <div className="flex justify-between gap-4 border-b border-line py-2">
            <dt>Dumpster rental</dt>
            <dd className="font-semibold tabular-nums">{money(quote.dumpsterAmount)}</dd>
          </div>
        ) : null}
        <div className="flex justify-between gap-4 py-2">
          <dt className="font-semibold">Roof total</dt>
          <dd className="font-semibold tabular-nums">{money(quote.total)}</dd>
        </div>
      </dl>
      {separate ? <p className="mt-2 text-xs text-muted">Priced separately from the solar financing.</p> : null}
    </section>
  );
}

function RoofStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-line px-3 py-2">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

function BatterySheet({ draft, includedInSolar }: { draft: ProposalDraft; includedInSolar: boolean }) {
  const chosen = selectedBatteryOffers(draft);
  const generator =
    draft.batteryOffers?.franklin?.selected && draft.generatorSmartModule ? draft.generatorSmartModulePrice || 0 : 0;
  return (
    <section className="proposal-sheet rounded-card border border-line bg-card p-4 shadow-sm sm:p-6">
      <p className="text-xs font-semibold tracking-widest text-accent uppercase">Home battery</p>
      <h2 className="font-display mt-1 text-2xl font-semibold">Battery storage</h2>
      {chosen.length === 0 ? (
        <p className="mt-3 text-sm text-muted">No battery brand is selected.</p>
      ) : (
        <dl className="mt-4 space-y-2">
          {chosen.map(({ brand, offer }) => (
            <div key={brand.id} className="flex items-baseline justify-between gap-4 border-b border-line py-2 text-sm">
              <dt>
                <span className="font-semibold">{brand.label}</span>
                <span className="text-muted">
                  {" "}
                  · {brand.model} · {offer.capacityKwh} kWh
                </span>
              </dt>
              <dd className="font-semibold tabular-nums">{money(offer.price)}</dd>
            </div>
          ))}
          {generator > 0 ? (
            <div className="flex items-baseline justify-between gap-4 border-b border-line py-2 text-sm">
              <dt>Franklin Generator Smart Module</dt>
              <dd className="font-semibold tabular-nums">{money(generator)}</dd>
            </div>
          ) : null}
        </dl>
      )}
      {includedInSolar ? (
        <p className="mt-2 text-xs text-muted">Included in the solar financing totals.</p>
      ) : chosen.length > 0 ? (
        <p className="mt-3 text-right text-sm font-semibold">Battery total {money(batteryOfferDollars(draft) + generator)}</p>
      ) : null}
    </section>
  );
}

function StandaloneTotal({ draft, roofTotal }: { draft: ProposalDraft; roofTotal: number }) {
  const generator =
    draft.batteryOffers?.franklin?.selected && draft.generatorSmartModule ? draft.generatorSmartModulePrice || 0 : 0;
  return (
    <section className="proposal-sheet rounded-card border border-line bg-card p-4 text-right shadow-sm">
      <p className="text-xs font-semibold tracking-widest text-accent uppercase">Proposal total</p>
      <p className="font-display text-3xl font-semibold">{money(roofTotal + batteryOfferDollars(draft) + generator)}</p>
    </section>
  );
}

function SpecRow({ label, qty, detail }: { label: string; qty: string; detail: string }) {
  return (
    <div className="grid grid-cols-[8.5rem_3.25rem_minmax(0,1fr)] items-baseline gap-x-2 border-b border-line py-1.5 text-sm last:border-b-0">
      <dt className={qty ? "text-accent" : ""}>{label}</dt>
      <dd className="text-left tabular-nums">{qty}</dd>
      <dd className="text-left break-words">{detail}</dd>
    </div>
  );
}

function ClosingPage() {
  return (
    <section className="proposal-close relative overflow-hidden rounded-card bg-panel px-6 py-10 text-panel-fg shadow-sm sm:px-10 sm:py-12">
      <div className="flex items-start justify-between gap-6">
        <div>
          <h2 className="font-display max-w-xl text-4xl font-semibold leading-tight text-white">
            Ready to Take Control of Your Energy Costs?
          </h2>
          <p className="mt-4 max-w-xs text-panel-muted">
            Get started with your financing prequalification today and start saving.
          </p>
        </div>
        <img src="/logo-mark.png" alt="Public Service Solar" className="h-16 w-auto shrink-0" />
      </div>

      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <ApplyLink href={CREDIT_HUMAN_URL}>Apply now — Credit Human</ApplyLink>
        <ApplyLink href={PROPEL_URL}>Apply now — Propel</ApplyLink>
        <ApplyLink href={PROJECTS_URL}>View Recent Projects</ApplyLink>
      </div>

      <h3 className="font-display mt-10 text-3xl font-semibold text-white">About Us</h3>
      <p className="mt-3 max-w-3xl text-sm leading-relaxed text-panel-muted">
        Since 2018, Public Service Solar has been a trusted leader in premium solar, battery storage, EV
        charging, and roofing installations. As a Solar Power World Top Solar Contractor, Enphase Platinum
        Installer, REC Certified Solar Professional, Tesla Powerwall Certified Installer, FranklinWH Certified
        Installer, and GAF Master Elite Roofer, we are committed to delivering excellence from start to finish.
        Our dedicated in-house team manages every aspect of your project—from design through installation—with
        a focus on quality, aesthetics, and craftsmanship. Backed by industry-leading manufacturer warranties
        and our Platinum Promise Lifetime Workmanship Warranty, you can invest with confidence and enjoy
        decades of clean energy.
      </p>

      <div className="mt-8 border-t border-white/15 pt-4 text-xs leading-relaxed text-panel-muted sm:ml-auto sm:max-w-xs sm:border-t-0 sm:pt-0 sm:text-right">
        <p>Burlington, NJ</p>
        <p>Levittown, PA</p>
        <p>Naples, FL</p>
        <a className="mt-2 inline-block text-accent underline" href="https://PublicServiceSolar.com" target="_blank" rel="noopener noreferrer">
          PublicServiceSolar.com
        </a>
        <p className="mt-2">NJ: #13VH10538000 · PA: #148404 · FL: #EC13013997</p>
        <p className="mt-2">© 2026 by Public Service Solar, LLC</p>
      </div>
    </section>
  );
}

function ApplyLink({ href, children }: { href: string; children: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center justify-center rounded-full bg-accent px-6 py-3 text-center text-base font-semibold text-white"
    >
      {children}
    </a>
  );
}

const CREDIT_HUMAN_URL =
  "https://app.loanspq.com/apply.aspx?lenderref=CHFCU042221&ClinicID=24f81646-a88e-424e-beb2-002c378eb7f5&WorkerID=6fd70a90-a8ae-4ee0-ba54-72480cd30779&referralsource=consumer&isloc=y&noencrypt";
const PROPEL_URL = "https://go.concertfin.com/r/910eb0844f0c";
const PROJECTS_URL =
  "https://portfolio.realworklabs.com/X7WrJKAEqn?box=47.24984680413558%2C-63.417740673920704%2C31.91541684514787%2C-85.63209689335686";

function FinanceBoard({ draft }: { draft: ProposalDraft }) {
  const products = selectedProducts(draft);
  const columns = products.length >= 3 ? "md:grid-cols-3" : products.length === 2 ? "md:grid-cols-2" : "";
  const loan = products.includes("ownership") ? computeFor(draft, "ownership") : null;
  const esaPrice = optionContractPrice(draft, "propel");
  const rates = [8.99, 9.99, 10.99];
  return (
    <section className="proposal-sheet rounded-card border border-line bg-card p-4 shadow-sm sm:p-6">
      <p className="text-xs font-semibold tracking-widest text-accent uppercase">The numbers</p>
      <h2 className="font-display mt-1 text-2xl font-semibold">Ways to pay</h2>
      {products.length === 0 ? (
        <p className="mt-3 text-sm text-muted">No financing option is selected.</p>
      ) : (
        <div className={`mt-4 grid gap-3 ${columns}`}>
          {products.map((product) => (
            <FinanceColumn key={product} draft={draft} product={product} />
          ))}
        </div>
      )}
      <p className="mt-5 text-sm">
        Over the next 25 years, you would pay{" "}
        <span className="font-semibold text-accent">{money(compute(draft).utility25, 0)}</span> to the utility.
        Not including the utility price going up one penny to inflation.
      </p>
      {loan && (
        <CreditHumanChart
          price={optionContractPrice(draft, "ownership")}
          apr={draft.apr}
          years={draft.termYears}
          payment={loan.payment}
        />
      )}
      {products.includes("propel") && (
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-md text-sm">
            <thead>
              <tr className="bg-accent text-left text-accent-ink">
                <th className="px-3 py-2 font-medium">Prepaid rate</th>
                {rates.map((rate) => (
                  <th key={rate} className="px-3 py-2 font-medium">
                    {rate.toFixed(2)}%
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-line">
                <td className="px-3 py-2">Monthly payment</td>
                {rates.map((rate) => (
                  <td key={rate} className="px-3 py-2">
                    {money(monthlyPayment(esaPrice, rate, draft.termYears))}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-6 text-xs leading-relaxed text-muted">
        Estimates use the numbers entered for this proposal and a typical seasonal production shape scaled to
        year-one kWh. REC prices move daily and are not guaranteed. A financed payment assumes approval for
        that product. Public Service Solar is not a lender and does not guarantee incentives or utility rates.
      </p>
    </section>
  );
}

function FinanceColumn({ draft, product }: { draft: ProposalDraft; product: Product }) {
  const math = computeFor(draft, product);
  const price = optionContractPrice(draft, product);
  const tiles: { label: string; value: string }[] = [];
  const pushSavings = (label: string, value: number, digits = 2) => {
    if (!Number.isFinite(value) || value < 0) return;
    tiles.push({ label, value: money(value, digits) });
  };
  if (product === "cash") {
    pushSavings("First-year utility savings", math.yearOneUtility, 0);
    pushSavings("First-year REC savings", math.yearOneRec);
    pushSavings("Total first-year returns", math.yearOneReturn, 0);
    if (math.paybackYears != null && math.paybackYears >= 0) {
      tiles.push({ label: "Payback", value: `${math.paybackYears.toFixed(1)} years` });
    }
  } else {
    pushSavings("Year 1 monthly savings", math.monthlySavings);
    tiles.push({ label: "Estimated monthly payment", value: money(math.payment) });
    pushSavings("25-year savings", math.lifetimeSavings, 0);
  }
  const detail =
    product === "cash"
      ? "Paid in full. Incentives stay with the homeowner."
      : product === "ownership"
        ? `$0 for 6 months, then ${money(math.payment)}/mo · ${draft.apr.toFixed(2)}% · ${formatYears(draft.termYears)} years`
        : `${money(math.payment)}/mo · ${draft.apr.toFixed(2)}% · ${formatYears(draft.termYears)} years`;
  return (
    <div className="flex flex-col rounded-card border border-line p-3">
      <h3 className="font-display text-lg font-semibold leading-tight">{productTitle(product)}</h3>
      <p className="mt-2 font-display text-2xl font-semibold text-accent">{money(price)}</p>
      <p className="text-[11px] font-semibold tracking-wide text-accent uppercase">
        {product === "propel" ? "Prepaid ESA amount" : "Solution price"}
      </p>
      <p className="mt-2 text-xs leading-snug text-muted">{detail}</p>
      <div className="mt-3 grid gap-2">
        {tiles.map((tile) => (
          <Stat key={tile.label} label={tile.label} value={tile.value} />
        ))}
      </div>
    </div>
  );
}

function formatYears(years: number): string {
  const rounded = Math.round(years * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function CreditHumanChart({
  price,
  apr,
  years,
  payment,
}: {
  price: number;
  apr: number;
  years: number;
  payment: number;
}) {
  const payMonths = Math.max(1, Math.round(years * 12));
  const endMonth = payMonths + 6;
  const endYears = endMonth / 12;
  const yMax = niceAxisMax(payment);
  const ticks = [1, 0.75, 0.5, 0.25, 0].map((share) => Math.round(yMax * share));
  const barHeight = yMax > 0 ? Math.min(100, (payment / yMax) * 100) : 0;
  const priceLabel = Number.isInteger(price) ? money(price, 0) : money(price);

  return (
    <div className="credit-human-chart mt-6">
      <h3 className="text-center text-lg font-semibold text-ink">
        Amount Financed {priceLabel} | Term {formatYears(years)} years at {apr.toFixed(2)}% APR
      </h3>
      <div className="mt-5 grid items-center gap-6 md:grid-cols-[minmax(0,1fr)_13.5rem]">
        <div className="min-w-0">
          <div className="flex h-56">
            <div className="flex h-full flex-col justify-between pr-2 text-right text-xs text-muted">
              {ticks.map((tick) => (
                <span key={tick}>{money(tick, 0)}</span>
              ))}
            </div>
            <div className="relative min-w-0 flex-1 border-b border-l border-ink/30">
              <div className="absolute inset-0 flex items-end">
                <div className="h-1.5 w-[7%] bg-[#c8cdc4]" />
                <div className="flex-1 bg-[#6f9a3c]" style={{ height: `${barHeight}%` }} />
              </div>
            </div>
          </div>
          <div className="mt-2 flex justify-between pl-12 text-sm font-semibold text-ink">
            <span>Month 7</span>
            <span>{Number.isInteger(endYears) ? `Year ${endYears}` : `Year ${endYears.toFixed(1)}`}</span>
          </div>
        </div>
        <div className="space-y-5 text-sm">
          <div>
            <p className="font-semibold">First 6 months:</p>
            <p className="mt-2 flex items-center gap-2">
              <span className="inline-block size-4 bg-[#c8cdc4]" />
              <span>$0/month</span>
            </p>
          </div>
          <div>
            <p className="font-semibold">Months 7–{endMonth}:</p>
            <p className="mt-2 flex items-start gap-2">
              <span className="mt-1 inline-block size-4 shrink-0 bg-[#6f9a3c]" />
              <span>
                <span className="text-2xl font-semibold">{money(payment, 0)}</span>
                /month
              </span>
            </p>
          </div>
        </div>
      </div>
      <p className="mt-4 text-xs leading-relaxed text-muted">
        Credit Human Credit Union. The first 6 months are deferred at $0. The payment shown is the estimate
        for this amount, {apr.toFixed(2)}% APR, and {formatYears(years)}-year term, and it starts in month 7.
        Subject to credit approval. Public Service Solar is not the lender.
      </p>
    </div>
  );
}

function niceAxisMax(value: number): number {
  const padded = Math.max(value, 1) * 1.25;
  const step = padded > 400 ? 100 : padded > 160 ? 40 : padded > 80 ? 20 : 10;
  return Math.ceil(padded / step) * step;
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-card bg-panel px-4 py-3 text-panel-fg">
      <p className="font-display text-2xl font-semibold text-accent">{value}</p>
      <p className="text-xs text-panel-muted">{label}</p>
    </div>
  );
}
