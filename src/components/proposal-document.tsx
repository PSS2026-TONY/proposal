import { useEffect } from "react";
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  batteryCountFor,
  batteryAddOnDollars,
  batteryOfferTotal,
  batteryWithAddOnsDollars,
  compute,
  computeFor,
  CREDIT_HUMAN_YEARS,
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
  pvSystemDollars,
  selectedBatteryOffers,
  selectedProducts,
  systemComponentRows,
  utilityRateLabel,
  type Product,
  type ProposalDraft,
} from "@/lib/proposal-model";
import { GAF_ROOF_MATERIALS, quoteRoof, wholeRoofSqFt } from "@/lib/roof-quote";

const PRINT_PAGE_PX = 7.45 * 96;

function fitProposalPages() {
  document.querySelectorAll<HTMLElement>(".proposal-sheet, .proposal-close").forEach((sheet) => {
    sheet.style.zoom = "1";
    sheet.style.width = "100%";
    let needed = sheet.scrollHeight;
    let fit = needed > PRINT_PAGE_PX ? PRINT_PAGE_PX / needed : 1;
    if (fit < 1) {
      sheet.style.width = `${100 / fit}%`;
      needed = sheet.scrollHeight;
      fit = needed > PRINT_PAGE_PX ? PRINT_PAGE_PX / needed : 1;
      sheet.style.width = fit < 1 ? `${100 / fit}%` : "";
    } else {
      sheet.style.width = "";
    }
    sheet.style.zoom = fit < 1 ? fit.toFixed(3) : "";
  });
}

function resetProposalPages() {
  document.querySelectorAll<HTMLElement>(".proposal-sheet, .proposal-close").forEach((sheet) => {
    sheet.style.zoom = "";
    sheet.style.width = "";
  });
}

export function ProposalDocument({ draft }: { draft: ProposalDraft }) {
  useEffect(() => {
    window.addEventListener("beforeprint", fitProposalPages);
    window.addEventListener("afterprint", resetProposalPages);
    return () => {
      window.removeEventListener("beforeprint", fitProposalPages);
      window.removeEventListener("afterprint", resetProposalPages);
    };
  }, []);
  const math = compute(draft);
  const src = designSrc(draft);
  const solarOn = proposalIncludesSolar(draft);
  const roofOn = proposalIncludesRoof(draft);
  const batteryOn = proposalIncludesBattery(draft);
  const roofQuote = quoteRoof(draft);
  const usage = draft.annualUsageKwh || 0;
  const production = draft.yearOneKwh || 0;
  const solarShare = usage > 0 ? Math.round(Math.min(100, (Math.min(production, usage) / usage) * 100)) : 0;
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
            <div className="system-chart flex h-24 items-center justify-center">
              <EnergyRing solar={solarShare} />
            </div>
            <p className="text-center text-xs text-muted">
              Solar {solarShare}% · Utility {100 - solarShare}% of annual usage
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
        <dl className="mt-3 space-y-2 text-sm" data-testid="solar-price">
          <div className="flex justify-between gap-4 py-2">
            <dt className="font-semibold">Solar system · {(draft.systemKw || 0).toFixed(3)} kW</dt>
            <dd className="font-semibold tabular-nums">{money(pvSystemDollars(draft, "cash"))}</dd>
          </div>
        </dl>
      </section>
      ) : null}

      {solarOn ? <WarrantyPage /> : null}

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
      {batteryOn ? <BatteryPages draft={draft} /> : null}

      {solarOn ? <FinancePages draft={draft} /> : null}

      <ClosingPage />
    </article>
  );
}

function ringPoint(cx: number, cy: number, r: number, degrees: number) {
  const rad = ((degrees - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function ringArc(cx: number, cy: number, r: number, start: number, end: number) {
  const from = ringPoint(cx, cy, r, start);
  const to = ringPoint(cx, cy, r, end);
  const large = end - start > 180 ? 1 : 0;
  return `M ${from.x} ${from.y} A ${r} ${r} 0 ${large} 1 ${to.x} ${to.y}`;
}

function EnergyRing({ solar }: { solar: number }) {
  const pct = Math.max(0, Math.min(100, solar));
  const r = 26;
  const width = 12;
  if (pct <= 0 || pct >= 100) {
    return (
      <svg viewBox="0 0 80 80" className="h-20 w-20" aria-hidden="true">
        <circle cx="40" cy="40" r={r} fill="none" stroke={pct >= 100 ? "var(--color-accent)" : "var(--color-line)"} strokeWidth={width} />
      </svg>
    );
  }
  const solarEnd = pct * 3.6;
  return (
    <svg viewBox="0 0 80 80" className="h-20 w-20" aria-hidden="true">
      <path d={ringArc(40, 40, r, solarEnd, 360)} fill="none" stroke="var(--color-line)" strokeWidth={width} />
      <path d={ringArc(40, 40, r, 0, solarEnd)} fill="none" stroke="var(--color-accent)" strokeWidth={width} />
    </svg>
  );
}

function WarrantyPage() {
  return (
    <section className="proposal-sheet warranty-sheet rounded-card border border-line bg-card p-4 shadow-sm sm:p-5">
      <div>
        <div>
          <p className="text-xs font-semibold tracking-widest text-accent uppercase">Built to last</p>
          <h2 className="font-display mt-1 text-3xl font-semibold">Lifetime warranties</h2>
          <div className="mt-2 text-center">
            <p className="font-display text-xl font-semibold">Lifetime Workmanship</p>
            <p className="font-display text-xl font-semibold">Lifetime Roof Penetration</p>
            <p className="mt-1 text-sm text-muted">Plus the manufacturer warranties on the equipment.</p>
          </div>
        </div>
      </div>
      <figure className="mt-3 overflow-hidden rounded-card">
        <img
          src="/products/solar-array.jpg"
          alt="Solar array with wire guards along the roof edge"
          className="warranty-photo h-72 w-full object-cover object-center"
        />
      </figure>
      <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
        <li className="rounded-lg border border-line px-3 py-2">
          <p className="font-semibold">Lifetime workmanship</p>
          <p className="text-muted">Platinum Promise covers our installation for the life of the system.</p>
        </li>
        <li className="rounded-lg border border-line px-3 py-2">
          <p className="font-semibold">Enphase Platinum</p>
          <p className="text-muted">Enphase microinverters, 25 years parts and labor warranty.</p>
        </li>
        <li className="rounded-lg border border-line px-3 py-2">
          <p className="font-semibold">Wire guards</p>
          <p className="text-muted">Guards along the array keep the wiring covered and protected.</p>
        </li>
      </ul>
      <div className="mt-4 flex justify-center">
        <img src="/products/enphase-platinum.png" alt="Enphase Platinum Installer" className="h-24 w-auto" />
      </div>
    </section>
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
      <p className="text-xs font-semibold tracking-widest text-accent">GAF Golden Pledge Lifetime Roofing System</p>
      <h2 className="font-display mt-1 text-2xl font-semibold">Roof shingle system</h2>
      <p className="mt-2 max-w-3xl text-sm text-muted">
        Timberline HDZ, tear-off, and disposal. Measurements come from the same Google Solar imagery as the
        calculator. A site survey confirms the final squares.
      </p>
      <dl className="mt-4 grid gap-2 sm:grid-cols-3">
        <RoofStat label="Whole roof" value={Math.round(wholeRoofSqFt(draft)).toLocaleString() + " sq ft"} />
        <RoofStat label="Sloped" value={`${Math.round(draft.slopedAreaSqFt).toLocaleString()} sq ft`} />
        <RoofStat label="Flat / under 15°" value={`${Math.round(draft.flatSqFt).toLocaleString()} sq ft`} />
      </dl>
      <ul className="mt-4 grid gap-1 text-sm sm:grid-cols-2">
        {GAF_ROOF_MATERIALS.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <dl className="mt-4 space-y-2 text-sm">
        <div className="flex justify-between gap-4 border-b border-line py-2">
          <dt>
            GAF system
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

const BATTERY_PRODUCT_IMAGE = {
  franklin: { src: "/products/franklin.jpg", alt: "FranklinWH battery" },
  tesla: { src: "/products/tesla.jpg", alt: "Tesla Powerwall" },
  enphase: { src: "/products/enphase-battery.jpg", alt: "Enphase IQ Battery 10C" },
} as const;

function BatteryPages({ draft }: { draft: ProposalDraft }) {
  const chosen = selectedBatteryOffers(draft);
  if (chosen.length === 0) {
    return (
      <section className="proposal-sheet rounded-card border border-line bg-card p-4 shadow-sm sm:p-6">
        <p className="text-xs font-semibold tracking-widest text-accent uppercase">Home battery</p>
        <h2 className="font-display mt-1 text-2xl font-semibold">Battery storage</h2>
        <p className="mt-3 text-sm text-muted">No battery brand is selected.</p>
      </section>
    );
  }
  return (
    <>
      {chosen.map(({ brand, offer }) => {
        const count = batteryCountFor(brand, offer);
        const capacityKwh = Math.round(count * brand.defaultKwh * 10) / 10;
        const generator = brand.id === "franklin" ? batteryAddOnDollars(draft, "franklin") : 0;
        const expansion = brand.id === "tesla" ? batteryAddOnDollars(draft, "tesla") : 0;
        const batteriesPrice = batteryOfferTotal(brand, offer);
        const price = Math.round((batteryOfferTotal(brand, offer) + generator + expansion) * 100) / 100;
        const payment = monthlyPayment(price, BATTERY_APR, CREDIT_HUMAN_YEARS);
        return (
          <section key={brand.id} className="proposal-sheet rounded-card border border-line bg-card p-4 shadow-sm sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold tracking-widest text-accent uppercase">Home battery</p>
                <h2 className="font-display mt-1 text-3xl font-semibold">{brand.label}</h2>
                <p className="mt-1 text-sm text-muted">
                  {count} × {brand.model} · {brand.defaultKwh} kWh each · {capacityKwh} kWh
                </p>
                <dl className="mt-3 space-y-1 text-sm" data-testid="battery-lines">
                  <div className="flex justify-between gap-4 border-b border-line py-1">
                    <dt>
                      {count} × {brand.model}
                    </dt>
                    <dd className="font-semibold tabular-nums">{money(batteriesPrice)}</dd>
                  </div>
                  {generator > 0 ? (
                    <div className="flex justify-between gap-4 border-b border-line py-1">
                      <dt>Generator Smart Module</dt>
                      <dd className="font-semibold tabular-nums">{money(generator)}</dd>
                    </div>
                  ) : null}
                  {expansion > 0 ? (
                    <div className="flex justify-between gap-4 border-b border-line py-1">
                      <dt>Expansion Pack</dt>
                      <dd className="font-semibold tabular-nums">{money(expansion)}</dd>
                    </div>
                  ) : null}
                  <div className="flex justify-between gap-4 py-1">
                    <dt className="font-semibold">Battery total</dt>
                    <dd className="font-semibold tabular-nums">{money(price)}</dd>
                  </div>
                </dl>
              </div>
              <img
                src={BATTERY_PRODUCT_IMAGE[brand.id].src}
                alt={BATTERY_PRODUCT_IMAGE[brand.id].alt}
                className="h-32 w-28 shrink-0 rounded-md bg-white object-contain"
              />
            </div>
            <p className="mt-4 font-display text-4xl font-semibold text-accent">{money(price)}</p>
            <p className="text-[11px] font-semibold tracking-wide text-accent uppercase">Credit Human amount</p>
            <p className="mt-2 text-sm text-muted">
              $0 for 6 months, then {money(payment)}/mo · {BATTERY_APR.toFixed(2)}% · {CREDIT_HUMAN_YEARS} years
            </p>
            <div className="number-tiles">
              <Stat label="First 6 months" value={money(0)} />
              <Stat label="Monthly payment starting month 7" value={money(payment)} />
            </div>
            <CreditHumanChart price={price} apr={BATTERY_APR} years={CREDIT_HUMAN_YEARS} payment={payment} />
          </section>
        );
      })}
    </>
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
      <img
        src="/products/enphase-platinum.png"
        alt="Enphase Platinum Installer"
        className="mt-4 h-24 w-auto"
      />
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

const BATTERY_APR = 8.99;

function FinancePages({ draft }: { draft: ProposalDraft }) {
  const products = selectedProducts(draft);
  if (products.length === 0) {
    return (
      <section className="proposal-sheet rounded-card border border-line bg-card p-4 shadow-sm sm:p-6">
        <p className="text-xs font-semibold tracking-widest text-accent uppercase">The numbers</p>
        <h2 className="font-display mt-1 text-2xl font-semibold">Ways to pay</h2>
        <p className="mt-3 text-sm text-muted">No financing option is selected.</p>
      </section>
    );
  }
  return (
    <>
      {products.map((product) => (
        <FinancePage key={product} draft={draft} product={product} />
      ))}
    </>
  );
}

function FinancePage({ draft, product }: { draft: ProposalDraft; product: Product }) {
  const mathBase = computeFor(draft, product);
  // Cash purchase shows the full project: solar + roof + batteries with add-ons.
  // Loan and ESA pages keep the solar financing price.
  const price =
    product === "cash"
      ? Math.round(
          ((proposalIncludesSolar(draft) ? optionContractPrice(draft, "cash") : 0) +
            (proposalIncludesRoof(draft) ? quoteRoof(draft).total : 0) +
            batteryWithAddOnsDollars(draft)) *
            100,
        ) / 100
      : optionContractPrice(draft, product);
  const math =
    product === "cash" && mathBase.yearOneReturn > 0
      ? { ...mathBase, paybackYears: price / mathBase.yearOneReturn }
      : mathBase;
  const tiles: { label: string; value: string }[] = [];
  let showNet = false;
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
    const utility = draft.monthlyBill || 0;
    const srec = draft.monthlyRec || 0;
    const net = utility - math.payment + srec;
    tiles.push({ label: "Avg monthly utility", value: money(utility) });
    tiles.push({ label: "Loan payment", value: money(math.payment) });
    tiles.push({ label: "Monthly SREC", value: money(srec) });
    if (net > 0) {
      showNet = true;
      tiles.push({ label: "Net vs utility", value: money(net) });
    }
  }
  const detail =
    product === "cash"
      ? "Paid in full. Incentives stay with the homeowner."
      : product === "ownership"
        ? `$0 for 6 months, then ${money(math.payment)}/mo · ${draft.apr.toFixed(2)}% · ${CREDIT_HUMAN_YEARS} years`
        : `$0 for 2 months, then ${money(math.payment)}/mo from month 3 after PTO · ${draft.apr.toFixed(2)}% · ${formatYears(draft.termYears)} years`;
  return (
    <section className="proposal-sheet finance-sheet rounded-card border border-line bg-card p-4 shadow-sm sm:p-6">
      <p className="text-xs font-semibold tracking-widest text-accent uppercase">The numbers</p>
      <h2 className="font-display mt-1 text-3xl font-semibold leading-tight">{productTitle(product)}</h2>
      <p className="mt-4 font-display text-4xl font-semibold text-accent">{money(price)}</p>
      <p className="text-[11px] font-semibold tracking-wide text-accent uppercase">
        {product === "propel" ? "Prepaid ESA amount" : "Solution price"}
      </p>
      <p className="mt-2 max-w-xl text-sm leading-snug text-muted">{detail}</p>
      <div className="number-tiles">
        {tiles.map((tile) => (
          <Stat key={tile.label} label={tile.label} value={tile.value} />
        ))}
      </div>
      {product !== "cash" ? (
        <p className="mx-auto mt-2 max-w-xl text-center text-xs text-muted">
          {showNet ? "Net vs utility is the average monthly bill minus the loan payment, plus the monthly SREC." : null}
          {product === "ownership" ? " The loan payment starts in month 7." : " The loan payment starts in month 3 from PTO."}
        </p>
      ) : null}
      {product === "cash" ? (
        <p className="mt-5 max-w-xl text-sm">
          Over the next 25 years, you would pay{" "}
          <span className="font-semibold text-accent">{money(math.utility25, 0)}</span> to the utility.
          Not including the utility price going up one penny to inflation.
        </p>
      ) : null}
      {product === "ownership" ? (
        <CreditHumanChart price={price} apr={draft.apr} years={CREDIT_HUMAN_YEARS} payment={math.payment} />
      ) : null}
      {product === "propel" ? (
        <PropelChart price={price} apr={draft.apr} years={draft.termYears} payment={math.payment} />
      ) : null}
      <p className="mt-6 max-w-3xl text-xs leading-relaxed text-muted">
        Estimates use the numbers entered for this proposal and a typical seasonal production shape scaled to
        year-one kWh. REC prices move daily and are not guaranteed. A financed payment assumes approval for
        that product. Public Service Solar is not a lender and does not guarantee incentives or utility rates.
      </p>
    </section>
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
  const endMonth = Math.max(1, Math.round(years * 12)) + 6;
  return (
    <PaymentChart
      price={price}
      apr={apr}
      years={years}
      payment={payment}
      deferMonths={6}
      startLabel="Month 7"
      zeroLabel="First 6 months:"
      payLabel={`Months 7–${endMonth}:`}
      footnote={`Credit Human Credit Union. The first 6 months are deferred at $0. The payment shown is the estimate for this amount, ${apr.toFixed(2)}% APR, and ${formatYears(years)}-year term, and it starts in month 7. Subject to credit approval. Public Service Solar is not the lender.`}
    />
  );
}

function PropelChart({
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
  const endMonth = Math.max(1, Math.round(years * 12)) + 2;
  return (
    <PaymentChart
      price={price}
      apr={apr}
      years={years}
      payment={payment}
      deferMonths={2}
      startLabel="Month 3 from PTO"
      zeroLabel="First 2 months:"
      payLabel={`Months 3–${endMonth}, from PTO:`}
      footnote={`No payment for the first 2 months. The loan starts in month 3 from permission to operate (PTO) at ${apr.toFixed(2)}% APR for ${formatYears(years)} years. Subject to approval. Public Service Solar is not the lender.`}
    />
  );
}

function PaymentChart({
  price,
  apr,
  years,
  payment,
  deferMonths,
  startLabel,
  zeroLabel,
  payLabel,
  footnote,
}: {
  price: number;
  apr: number;
  years: number;
  payment: number;
  deferMonths: number;
  startLabel: string;
  zeroLabel: string;
  payLabel: string;
  footnote: string;
}) {
  const payMonths = Math.max(1, Math.round(years * 12));
  const endMonth = payMonths + deferMonths;
  const endYears = endMonth / 12;
  const yMax = niceAxisMax(payment);
  const ticks = [1, 0.75, 0.5, 0.25, 0].map((share) => Math.round(yMax * share));
  const barHeight = yMax > 0 ? Math.min(100, (payment / yMax) * 100) : 0;
  const priceLabel = Number.isInteger(price) ? money(price, 0) : money(price);
  const stub = deferMonths <= 2 ? "w-[3%]" : "w-[7%]";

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
                <div className={`h-1.5 ${stub} bg-[#c8cdc4]`} />
                <div className="flex-1 bg-[#F0B31E]" style={{ height: `${barHeight}%` }} />
              </div>
            </div>
          </div>
          <div className="mt-2 flex justify-between pl-12 text-sm font-semibold text-ink">
            <span>{startLabel}</span>
            <span>{Number.isInteger(endYears) ? `Year ${endYears}` : `Year ${endYears.toFixed(1)}`}</span>
          </div>
        </div>
        <div className="space-y-5 text-sm">
          <div>
            <p className="font-semibold">{zeroLabel}</p>
            <p className="mt-2 flex items-center gap-2">
              <span className="inline-block size-4 bg-[#c8cdc4]" />
              <span>$0/month</span>
            </p>
          </div>
          <div>
            <p className="font-semibold">{payLabel}</p>
            <p className="mt-2 flex items-start gap-2">
              <span className="mt-1 inline-block size-4 shrink-0 bg-[#F0B31E]" />
              <span>
                <span className="text-2xl font-semibold">{money(payment, 0)}</span>
                /month
              </span>
            </p>
          </div>
        </div>
      </div>
      <p className="mt-4 text-xs leading-relaxed text-muted">{footnote}</p>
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
    <div className="number-tile">
      <p className="font-display text-xl font-semibold text-white">{value}</p>
      <p className="text-[11px] leading-tight text-panel-muted">{label}</p>
    </div>
  );
}
