import { createFileRoute } from "@tanstack/react-router";
import { ProposalDocument } from "@/components/proposal-document";
import { loadPublicProposal } from "@/lib/proposal-share.functions";

export const Route = createFileRoute("/p/$id")({
  loader: ({ params }) => loadPublicProposal({ data: params.id }),
  head: ({ loaderData }) => ({
    meta: [
      {
        title:
          loaderData?.status === "ok"
            ? `${loaderData.draft.clientName || "Solar proposal"} · Public Service Solar`
            : "Proposal not found",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PublicProposalPage,
});

function PublicProposalPage() {
  const result = Route.useLoaderData();
  if (result.status === "unavailable") {
    return (
      <StatusPage
        title="This proposal can't be opened right now"
        body="The link is valid, but the saved proposal is temporarily unavailable. Try again in a few minutes."
      />
    );
  }
  if (result.status !== "ok") {
    return (
      <StatusPage
        title="Proposal not found"
        body="This link does not match a saved proposal. Ask Public Service Solar for a new one."
      />
    );
  }
  // Customer view only. The staff Agreement snapshot stays on the intake studio.
  return (
    <main className="min-h-screen bg-paper">
      <div className="mx-auto max-w-[90rem] px-4 py-6">
        <ProposalDocument draft={result.draft} />
      </div>
    </main>
  );
}

function StatusPage({ title, body }: { title: string; body: string }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center px-6 text-center">
      <img src="/logo-mark.png" alt="" className="h-16 w-auto" />
      <h1 className="font-display mt-6 text-3xl font-semibold">{title}</h1>
      <p className="mt-3 text-muted">{body}</p>
      <a className="mt-6 text-accent underline" href="https://www.PublicServiceSolar.com">
        Public Service Solar
      </a>
    </main>
  );
}
