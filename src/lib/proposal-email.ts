import { customerFirstName, oneLineNote } from "./proposal-snapshot.ts";

export const EMAIL_SUBJECT = "Your Solar Proposal Is Ready!";
export const NOTHING_SENT_NOTICE = "Nothing was sent.";
export const DEFAULT_PUBLIC_PROPOSAL_BASE_URL = "https://proposals.publicservicesolutions.com";
export const DEFAULT_FROM_ADDRESS = "Public Service Solar <proposals@publicservicesolar.com>";
export const DEFAULT_CALENDLY_URL = "https://calendly.com/solarconsultation-publicservice/45min";

const EMAIL_ON = new Set(["true", "1", "yes", "on"]);

export type ProposalEmailInput = {
  customerName: string;
  preparerNote: string;
  proposalUrl: string;
  calendlyUrl: string;
  assetBaseUrl: string;
};

export type EmailAssets = {
  logo: string;
  rec: string;
  franklin: string;
  enphase: string;
  tesla: string;
};

export function proposalEmailEnabled(value: string | undefined): boolean {
  return EMAIL_ON.has((value ?? "").trim().toLowerCase());
}

export function emailPreviewAllowed(vercelEnv: string | undefined): boolean {
  return vercelEnv !== "production";
}

export function resolveFromAddress(value: string | undefined): string {
  const trimmed = value?.trim();
  return trimmed || DEFAULT_FROM_ADDRESS;
}

export function resolveCalendlyUrl(value: string | undefined): string {
  return safeHttpUrl(value, DEFAULT_CALENDLY_URL);
}

/**
 * Explicit PUBLIC_PROPOSAL_BASE_URL always wins.
 * In local dev and Vercel preview, an unset variable uses the request origin.
 * Production falls back to the public proposals domain.
 */
export function resolvePublicProposalBaseUrl(options: {
  configured: string | undefined;
  vercelEnv: string | undefined;
  requestOrigin: string | undefined;
}): string {
  const configured = safeHttpUrl(options.configured, "");
  if (configured) return stripTrailingSlash(configured);
  const previewOrLocal =
    !options.vercelEnv || options.vercelEnv === "preview" || options.vercelEnv === "development";
  const origin = safeHttpUrl(options.requestOrigin, "");
  if (previewOrLocal && origin) return stripTrailingSlash(origin);
  return DEFAULT_PUBLIC_PROPOSAL_BASE_URL;
}

export function emailAssetUrls(assetBaseUrl: string): EmailAssets {
  const base = stripTrailingSlash(assetBaseUrl);
  return {
    logo: `${base}/email/logo.png`,
    rec: `${base}/email/rec.png`,
    franklin: `${base}/email/franklin.png`,
    enphase: `${base}/email/enphase.png`,
    tesla: `${base}/email/tesla.png`,
  };
}

export function renderProposalEmail(input: ProposalEmailInput): string {
  const firstName = escapeHtml(customerFirstName(input.customerName));
  const note = oneLineNote(input.preparerNote);
  const proposalUrl = escapeHtml(safeHttpUrl(input.proposalUrl, "#"));
  const calendlyUrl = escapeHtml(resolveCalendlyUrl(input.calendlyUrl));
  const assets = emailAssetUrls(input.assetBaseUrl || DEFAULT_PUBLIC_PROPOSAL_BASE_URL);
  const introMargin = note ? "0 0 14px 0" : "0 0 30px 0";
  const noteHtml = note
    ? `<p style="margin: 0 0 30px 0; font-family: Arial,Helvetica,sans-serif; font-size: 20px; line-height: 31px; color: #ffffff; font-weight: 400;">${escapeHtml(note)}</p>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${EMAIL_SUBJECT}</title>
</head>
<body style="margin: 0; padding: 0; background: #F0EFEE;">
<table class="tinytbl" style="background: #F0EFEE; margin: 0; padding: 0;" role="presentation" border="0" width="100%" cellspacing="0" cellpadding="0">
<tbody>
<tr>
<td style="padding: 28px 12px;" align="center">
<table class="tinytbl" style="width: 700px; max-width: 700px; background: #ffffff; border-radius: 18px; overflow: hidden;" role="presentation" border="0" width="700" cellspacing="0" cellpadding="0">
<tbody>
<tr>
<td style="padding: 32px 24px 26px 24px; background: #ffffff;" align="center"><img src="${escapeHtml(assets.logo)}" alt="Public Service Solar" width="360" /></td>
</tr>
<tr>
<td style="padding: 0; background: #ffffff;">
<table class="tinytbl" role="presentation" border="0" width="100%" cellspacing="0" cellpadding="0">
<tbody>
<tr>
<td style="background: #F0B31E; font-size: 1px; line-height: 1px;" width="50%" height="7">&nbsp;</td>
<td style="background: #DB3A31; font-size: 1px; line-height: 1px;" width="50%" height="7">&nbsp;</td>
</tr>
</tbody>
</table>
</td>
</tr>
<tr>
<td style="background: #303236; padding: 48px 42px 46px 42px;" align="center" bgcolor="#303236">
<h1 style="margin: 0 0 18px 0; font-family: Arial,Helvetica,sans-serif; font-size: 42px; line-height: 50px; font-weight: 800; color: #ffffff;">Your Solar Proposal Is Ready!</h1>
<p style="margin: 0 0 14px 0; font-family: Arial,Helvetica,sans-serif; font-size: 20px; line-height: 31px; color: #ffffff; font-weight: 400;">Dear ${firstName},</p>
<p style="margin: ${introMargin}; font-family: Arial,Helvetica,sans-serif; font-size: 20px; line-height: 31px; color: #ffffff; font-weight: 400;">Public Service Solar has prepared your custom solar proposal based on your home, energy usage, and goals.</p>
${noteHtml}
<table class="tinytbl" role="presentation" border="0" cellspacing="0" cellpadding="0" align="center">
<tbody>
<tr>
<td style="background: #DB3A31; border-radius: 8px;" align="center" bgcolor="#DB3A31"><a style="display: inline-block; padding: 18px 34px; font-family: Arial,Helvetica,sans-serif; font-size: 20px; line-height: 24px; font-weight: bold; color: #ffffff; text-decoration: none; border-radius: 8px;" href="${proposalUrl}"> View Your Custom Proposal </a></td>
</tr>
</tbody>
</table>
<p style="margin: 24px 0 0 0; font-family: Arial,Helvetica,sans-serif; font-size: 16px; line-height: 24px; color: #f0efee;">After reviewing your proposal, you can schedule a call with us below.</p>
</td>
</tr>
<tr>
<td style="padding: 34px 32px 18px 32px; background: #ffffff;" align="center">
<h2 style="margin: 0 0 12px 0; font-family: Arial,Helvetica,sans-serif; font-size: 30px; line-height: 38px; color: #303236; font-weight: 800;">Want to Review It Together?</h2>
<p style="margin: 0 0 24px 0; font-family: Arial,Helvetica,sans-serif; font-size: 18px; line-height: 28px; color: #55585a;">Book a proposal review with one of our solar consultants.</p>
<table class="tinytbl" role="presentation" border="0" cellspacing="0" cellpadding="0" align="center">
<tbody>
<tr>
<td style="background: #F0B31E; border-radius: 8px;" align="center" bgcolor="#F0B31E"><a style="display: inline-block; padding: 16px 30px; font-family: Arial,Helvetica,sans-serif; font-size: 18px; line-height: 22px; font-weight: bold; color: #303236; text-decoration: none; border-radius: 8px;" href="${calendlyUrl}"> Schedule My Proposal Review </a></td>
</tr>
</tbody>
</table>
</td>
</tr>
<tr>
<td style="padding: 30px 34px 10px 34px; background: #ffffff;">
<h2 style="margin: 0 0 24px 0; font-family: Arial,Helvetica,sans-serif; font-size: 32px; line-height: 40px; color: #303236; text-align: center; font-weight: 800;">Why Homeowners Choose Public Service Solar</h2>
<table class="tinytbl" role="presentation" border="0" width="100%" cellspacing="0" cellpadding="0">
<tbody>
<tr>
<td style="padding: 0 10px 20px 0;" valign="top" width="50%">
<table class="tinytbl" style="background: #F0EFEE; border-radius: 14px;" role="presentation" border="0" width="100%" cellspacing="0" cellpadding="0">
<tbody>
<tr>
<td style="padding: 24px;">
<div style="font-size: 28px; line-height: 32px; margin-bottom: 10px;">👷</div>
<h3 style="margin: 0 0 10px 0; font-family: Arial,Helvetica,sans-serif; font-size: 22px; line-height: 28px; color: #303236; font-weight: 800;">In-House Installation Team</h3>
<p style="margin: 0; font-family: Arial,Helvetica,sans-serif; font-size: 17px; line-height: 26px; color: #303236;">Your project is installed by our own trained team, not random subcontractors.</p>
</td>
</tr>
</tbody>
</table>
</td>
<td style="padding: 0 0 20px 10px;" valign="top" width="50%">
<table class="tinytbl" style="background: #F0EFEE; border-radius: 14px;" role="presentation" border="0" width="100%" cellspacing="0" cellpadding="0">
<tbody>
<tr>
<td style="padding: 24px;">
<div style="font-size: 28px; line-height: 32px; margin-bottom: 10px;">🛡️</div>
<h3 style="margin: 0 0 10px 0; font-family: Arial,Helvetica,sans-serif; font-size: 22px; line-height: 28px; color: #303236; font-weight: 800;">Lifetime Workmanship Warranty</h3>
<p style="margin: 0; font-family: Arial,Helvetica,sans-serif; font-size: 17px; line-height: 26px; color: #303236;">Our Platinum Promise gives you lasting peace of mind on the workmanship.</p>
</td>
</tr>
</tbody>
</table>
</td>
</tr>
<tr>
<td style="padding: 0 10px 20px 0;" valign="top" width="50%">
<table class="tinytbl" style="background: #F0EFEE; border-radius: 14px;" role="presentation" border="0" width="100%" cellspacing="0" cellpadding="0">
<tbody>
<tr>
<td style="padding: 24px;">
<div style="font-size: 28px; line-height: 32px; margin-bottom: 10px;">💰</div>
<h3 style="margin: 0 0 10px 0; font-family: Arial,Helvetica,sans-serif; font-size: 22px; line-height: 28px; color: #303236; font-weight: 800;">Financing That Fits You</h3>
<p style="margin: 0; font-family: Arial,Helvetica,sans-serif; font-size: 17px; line-height: 26px; color: #303236;">Cash, loans, leases, PPAs, and prepaid leases. We can help you compare every option.</p>
</td>
</tr>
</tbody>
</table>
</td>
<td style="padding: 0 0 20px 10px;" valign="top" width="50%">
<table class="tinytbl" style="background: #F0EFEE; border-radius: 14px;" role="presentation" border="0" width="100%" cellspacing="0" cellpadding="0">
<tbody>
<tr>
<td style="padding: 24px;">
<div style="font-size: 28px; line-height: 32px; margin-bottom: 10px;">⭐</div>
<h3 style="margin: 0 0 10px 0; font-family: Arial,Helvetica,sans-serif; font-size: 22px; line-height: 28px; color: #303236; font-weight: 800;">Trusted Since 2018</h3>
<p style="margin: 0; font-family: Arial,Helvetica,sans-serif; font-size: 17px; line-height: 26px; color: #303236;">Serving homeowners with premium solar, batteries, roofing, and EV charging.</p>
</td>
</tr>
</tbody>
</table>
</td>
</tr>
</tbody>
</table>
</td>
</tr>
<tr>
<td style="padding: 26px 28px 34px 28px; background: #ffffff;" align="center">
<h2 style="margin: 0 0 20px 0; font-family: Arial,Helvetica,sans-serif; font-size: 28px; line-height: 36px; color: #303236; font-weight: 800;">Premium Installation Partners</h2>
<table class="tinytbl" style="border-top: 1px solid #cccccc; border-bottom: 1px solid #cccccc; width: 100%;" role="presentation" border="0" width="100%" cellspacing="0" cellpadding="0">
<tbody>
<tr>
<td style="padding: 20px 8px; width: 29.8701%;" align="center"><img src="${escapeHtml(assets.rec)}" alt="REC Certified Solar Professional" height="56" /></td>
<td style="padding: 20px 8px; width: 31.1688%;" align="center"><img src="${escapeHtml(assets.franklin)}" alt="FranklinWH Certified Installer" width="184" height="35" /></td>
<td style="padding: 20px 8px; width: 10.3896%;" align="center"><img src="${escapeHtml(assets.enphase)}" alt="Enphase Platinum Installer" width="80" height="80" /></td>
<td style="padding: 20px 8px; width: 28.5714%;" align="center"><img src="${escapeHtml(assets.tesla)}" alt="Tesla Powerwall Certified Installer" width="207" height="84" /></td>
</tr>
</tbody>
</table>
</td>
</tr>
<tr>
<td style="padding: 0 34px 34px 34px; background: #ffffff;">
<table class="tinytbl" style="background: #F0EFEE; border-radius: 16px;" role="presentation" border="0" width="100%" cellspacing="0" cellpadding="0">
<tbody>
<tr>
<td style="padding: 30px;">
<h2 style="margin: 0 0 18px 0; font-family: Arial,Helvetica,sans-serif; font-size: 30px; line-height: 38px; color: #303236; font-weight: 800;">Why Buy From Us?</h2>
<table class="tinytbl" role="presentation" border="0" width="100%" cellspacing="0" cellpadding="0">
<tbody>
<tr>
<td style="font-family: Arial,Helvetica,sans-serif; font-size: 17px; line-height: 30px; color: #303236; padding-right: 12px;" valign="top" width="50%">✓ Premium REC solar panels<br />✓ Enphase microinverters<br />✓ In-house electricians &amp; installers<br />✓ Hidden conduit whenever possible</td>
<td style="font-family: Arial,Helvetica,sans-serif; font-size: 17px; line-height: 30px; color: #303236; padding-left: 12px;" valign="top" width="50%">✓ Lifetime Workmanship Warranty<br />✓ Financing options for every homeowner<br />✓ Roofing, batteries &amp; EV charging<br />✓ Thousands of happy homeowners</td>
</tr>
</tbody>
</table>
</td>
</tr>
</tbody>
</table>
</td>
</tr>
<tr>
<td style="padding: 0 34px 38px 34px; background: #ffffff;">
<table class="tinytbl" style="background: #FFF8E8; border-left: 6px solid #F0B31E;" role="presentation" border="0" width="100%" cellspacing="0" cellpadding="0">
<tbody>
<tr>
<td style="padding: 26px 28px;">
<h2 style="margin: 0 0 10px 0; font-family: Arial,Helvetica,sans-serif; font-size: 28px; line-height: 36px; color: #303236; font-weight: 800;">Ready to Review?</h2>
<p style="margin: 0 0 20px 0; font-family: Arial,Helvetica,sans-serif; font-size: 18px; line-height: 28px; color: #303236;">Click below to open your personalized solar proposal anytime.</p>
<table class="tinytbl" role="presentation" border="0" cellspacing="0" cellpadding="0">
<tbody>
<tr>
<td style="background: #DB3A31; border-radius: 8px;" align="center" bgcolor="#DB3A31"><a style="display: inline-block; padding: 16px 28px; font-family: Arial,Helvetica,sans-serif; font-size: 18px; line-height: 22px; font-weight: bold; color: #ffffff; text-decoration: none; border-radius: 8px;" href="${proposalUrl}"> View Your Custom Proposal </a></td>
</tr>
</tbody>
</table>
</td>
</tr>
</tbody>
</table>
</td>
</tr>
<tr>
<td style="padding: 4px 34px 42px 34px; background: #ffffff;" align="center">
<h2 style="margin: 0 0 12px 0; font-family: Arial,Helvetica,sans-serif; font-size: 30px; line-height: 38px; color: #303236; font-weight: 800;">Questions About Your Proposal?</h2>
<p style="margin: 0 0 12px 0; font-family: Arial,Helvetica,sans-serif; font-size: 18px; line-height: 28px; color: #55585a;">Contact Tony Lostracco directly.</p>
<p style="margin: 0; font-family: Arial,Helvetica,sans-serif; font-size: 20px; line-height: 32px; color: #303236; font-weight: bold;">(888) 270-2884<br /><a style="color: #db3a31; text-decoration: none;" href="mailto:tony@publicservicesolar.com">tony@publicservicesolar.com</a></p>
</td>
</tr>
<tr>
<td style="background: #303236; padding: 34px 24px;" align="center" bgcolor="#303236"><img src="${escapeHtml(assets.logo)}" alt="Public Service Solar" width="260" />
<p style="margin: 0 0 8px 0; font-family: Arial,Helvetica,sans-serif; font-size: 18px; line-height: 28px; color: #ffffff; font-weight: bold;">(844) 700-9782</p>
<p style="margin: 0 0 12px 0; font-family: Arial,Helvetica,sans-serif; font-size: 16px; line-height: 26px; color: #ffffff;"><a style="color: #ffffff; text-decoration: none;" href="https://www.PublicServiceSolar.com">www.PublicServiceSolar.com</a></p>
<p style="margin: 0 0 12px 0; font-family: Arial,Helvetica,sans-serif; font-size: 14px; line-height: 22px; color: #f0efee;">340 E Broad Street, Unit 1A, Burlington, NJ 08016<br />Burlington, NJ &bull; Levittown, PA &bull; Naples, FL</p>
<p style="margin: 0; font-family: Arial,Helvetica,sans-serif; font-size: 13px; line-height: 21px; color: #cccccc;">NJ HIC #13VH10538000 &nbsp; | &nbsp; PA HIC #148404 &nbsp; | &nbsp; FL HIC #EC13013997</p>
</td>
</tr>
</tbody>
</table>
</td>
</tr>
</tbody>
</table>
</body>
</html>`;
}

export async function runEmailDelivery(options: {
  flag: string | undefined;
  send: () => Promise<void>;
}): Promise<{ sent: true } | { sent: false; notice: typeof NOTHING_SENT_NOTICE }> {
  if (!proposalEmailEnabled(options.flag)) {
    return { sent: false, notice: NOTHING_SENT_NOTICE };
  }
  await options.send();
  return { sent: true };
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function safeHttpUrl(value: string | undefined, fallback: string): string {
  const trimmed = value?.trim();
  if (!trimmed) return fallback;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "https:" && url.protocol !== "http:") return fallback;
    return url.toString();
  } catch {
    return fallback;
  }
}

function stripTrailingSlash(value: string): string {
  return value.replace(/\/+$/, "");
}
