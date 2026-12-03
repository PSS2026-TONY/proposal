import { useEffect, useRef } from "react";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { loadEmailPreview } from "@/lib/proposal-share.functions";

export const Route = createFileRoute("/email-preview")({
  loader: async () => {
    const result = await loadEmailPreview();
    if (!result) throw notFound();
    return result;
  },
  notFoundComponent: EmailPreviewMissing,
  component: EmailPreviewPage,
});

function EmailPreviewPage() {
  const { html } = Route.useLoaderData();
  const frameRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const resize = () => {
      const height = frame.contentDocument?.documentElement.scrollHeight;
      if (height) frame.style.height = `${height}px`;
    };
    frame.addEventListener("load", resize);
    resize();
    return () => frame.removeEventListener("load", resize);
  }, [html]);

  return (
    <main className="min-h-screen bg-[#F0EFEE]">
      <iframe
        ref={frameRef}
        title="Your Solar Proposal Is Ready!"
        srcDoc={html}
        className="block w-full border-0 bg-[#F0EFEE]"
        style={{ height: "1600px" }}
      />
    </main>
  );
}

function EmailPreviewMissing() {
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center px-6 text-center">
      <h1 className="font-display text-3xl font-semibold">Not found</h1>
    </main>
  );
}
