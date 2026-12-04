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
import { emailMatchesStoredProposal } from "@/lib/proposal-share-id";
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
  const confirmed = await confirmEmailCustomer(input);
  if (confirmed.blocked) return { sent: false, notice: confirmed.notice };
  const html = renderProposalEmail({
    customerName: confirmed.customerName,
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
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/api[_ ]?key|re_[A-Za-z0-9]/i.test(message)) {
      throw new Error("Email could not be sent.");
    }
    throw new Error(message.slice(0, 200) || "Email could not be sent.");
  }
  const { logProposalSend } = await import("@/lib/proposal-sheet.server");
  await logProposalSend({
    customerName: confirmed.customerName,
    id: input.id,
    preparedBy: input.preparedBy,
    action: "emailed",
  });
  return { sent: true };
}

async function confirmEmailCustomer(
  input: SendProposalEmailInput,
): Promise<{ blocked: false; customerName: string } | { blocked: true; notice: string }> {
  const { readStoredProposal } = await import("@/lib/proposal-blob.server");
  const stored = await readStoredProposal(input.id);
  if (stored.status === "missing") {
    return { blocked: true, notice: "This proposal link could not be confirmed. Press Send again." };
  }
  if (stored.status === "ok") {
    if (!emailMatchesStoredProposal(stored.draft, input)) {
      return {
        blocked: true,
        notice: `This link belongs to ${stored.draft.clientName}. Close this window and press Send to create a new link.`,
      };
    }
    return { blocked: false, customerName: stored.draft.clientName };
  }
  return { blocked: false, customerName: input.customerName };
}
