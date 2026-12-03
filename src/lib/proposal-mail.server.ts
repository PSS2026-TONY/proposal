import { getRequestUrl } from "@tanstack/react-start/server";
import {
  EMAIL_SUBJECT,
  proposalEmailEnabled,
  renderProposalEmail,
  resolveCalendlyUrl,
  resolveFromAddress,
  resolvePublicProposalBaseUrl,
  runEmailDelivery,
} from "@/lib/proposal-email";
import type { SendProposalEmailInput } from "@/lib/proposal-snapshot";

export type ShareContext = {
  assetBaseUrl: string;
  calendlyUrl: string;
  emailEnabled: boolean;
  fromAddress: string;
};

export function currentShareContext(): ShareContext {
  let requestOrigin: string | undefined;
  try {
    requestOrigin = getRequestUrl({ xForwardedHost: true, xForwardedProto: true }).origin;
  } catch {
    requestOrigin = undefined;
  }
  return {
    assetBaseUrl: resolvePublicProposalBaseUrl({
      configured: process.env.PUBLIC_PROPOSAL_BASE_URL,
      vercelEnv: process.env.VERCEL_ENV,
      requestOrigin,
    }),
    calendlyUrl: resolveCalendlyUrl(process.env.PROPOSAL_REVIEW_CALENDLY_URL),
    emailEnabled: proposalEmailEnabled(process.env.PROPOSAL_EMAIL_ENABLED),
    fromAddress: resolveFromAddress(process.env.PROPOSAL_FROM_EMAIL),
  };
}

export function proposalPageUrl(assetBaseUrl: string, id: string): string {
  return `${assetBaseUrl}/p/${id}`;
}

export async function deliverProposalEmail(
  input: SendProposalEmailInput,
  links: ShareContext,
): Promise<{ sent: boolean; notice?: string }> {
  const html = renderProposalEmail({
    customerName: input.customerName,
    preparerNote: input.preparerNote,
    proposalUrl: proposalPageUrl(links.assetBaseUrl, input.id),
    calendlyUrl: links.calendlyUrl,
    assetBaseUrl: links.assetBaseUrl,
  });
  try {
    const decision = await runEmailDelivery({
      flag: process.env.PROPOSAL_EMAIL_ENABLED,
      send: async () => {
        const key = process.env.RESEND_API_KEY?.trim();
        if (!key) throw new Error("RESEND_API_KEY is not set.");
        const { Resend } = await import("resend");
        const resend = new Resend(key);
        const result = await resend.emails.send({
          from: links.fromAddress,
          to: input.customerEmail,
          subject: EMAIL_SUBJECT,
          html,
        });
        if (result.error) throw new Error(result.error.message || "Email could not be sent.");
      },
    });
    if (!decision.sent) return { sent: false, notice: decision.notice };
    return { sent: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/api[_ ]?key|re_[A-Za-z0-9]/i.test(message)) {
      throw new Error("Email could not be sent.");
    }
    throw new Error(message.slice(0, 200) || "Email could not be sent.");
  } finally {
    const { logProposalSend } = await import("@/lib/proposal-sheet.server");
    await logProposalSend({
      customerName: input.customerName,
      id: input.id,
      preparedBy: input.preparedBy,
    });
  }
}
