import { createServerFn } from "@tanstack/react-start";
import { emailPreviewAllowed, renderProposalEmail } from "@/lib/proposal-email";
import { requestedShareId } from "@/lib/proposal-share-id";
import { isProposalId, parseProposalDraft, parseSendProposalEmail } from "@/lib/proposal-snapshot";
import type { ProposalDraft } from "@/lib/proposal-model";

export type PublishResult = {
  id: string;
  url: string;
  emailEnabled: boolean;
  calendlyUrl: string;
  assetBaseUrl: string;
  fromAddress: string;
};

export type PublicProposalResponse =
  { status: "missing" } | { status: "unavailable" } | { status: "ok"; draft: ProposalDraft };

export type SendEmailResponse = { sent: boolean; notice?: string };

export const publishProposal = createServerFn({ method: "POST" })
  .validator((input: unknown) => ({
    draft: parseProposalDraft(input),
    shareId: requestedShareId(input),
  }))
  .handler(async ({ data }): Promise<PublishResult> => {
    const { assertSameSiteRequest } = await import("@/lib/auth/isolation.server");
    assertSameSiteRequest();
    const { saveProposalBlobs } = await import("@/lib/proposal-blob.server");
    const { currentShareContext, proposalPageUrl } = await import("@/lib/proposal-mail.server");
    const stored = await saveProposalBlobs(data.draft, data.shareId);
    const links = currentShareContext();
    return {
      id: stored.id,
      url: proposalPageUrl(links.assetBaseUrl, stored.id),
      emailEnabled: links.emailEnabled,
      calendlyUrl: links.calendlyUrl,
      assetBaseUrl: links.assetBaseUrl,
      fromAddress: links.fromAddress,
    };
  });

export const loadPublicProposal = createServerFn({ method: "GET" })
  .validator((id: unknown): string => (typeof id === "string" ? id : ""))
  .handler(async ({ data }): Promise<PublicProposalResponse> => {
    if (!isProposalId(data)) return { status: "missing" };
    const { readStoredProposal } = await import("@/lib/proposal-blob.server");
    return readStoredProposal(data);
  });

export const sendProposalEmail = createServerFn({ method: "POST" })
  .validator((input: unknown) => parseSendProposalEmail(input))
  .handler(async ({ data }): Promise<SendEmailResponse> => {
    const { assertSameSiteRequest } = await import("@/lib/auth/isolation.server");
    assertSameSiteRequest();
    const { currentShareContext, deliverProposalEmail } =
      await import("@/lib/proposal-mail.server");
    return deliverProposalEmail(data, currentShareContext());
  });

export const loadEmailPreview = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ html: string } | null> => {
    const { currentShareContext, proposalPageUrl } = await import("@/lib/proposal-mail.server");
    if (!emailPreviewAllowed(process.env.VERCEL_ENV)) return null;
    const links = currentShareContext();
    return {
      html: renderProposalEmail({
        customerName: "Jordan Hale",
        preparerNote: "I sized this system around your south roof and last year's usage.",
        proposalUrl: proposalPageUrl(links.assetBaseUrl, "emailpreviewsample0001"),
        calendlyUrl: links.calendlyUrl,
        assetBaseUrl: links.assetBaseUrl,
      }),
    };
  },
);
