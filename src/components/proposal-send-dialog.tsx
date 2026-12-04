import { useEffect, useId, useMemo, useRef, useState } from "react";
import { NOTHING_SENT_NOTICE, renderProposalEmail } from "@/lib/proposal-email";
import { sendProposalEmail, type PublishResult } from "@/lib/proposal-share.functions";
import { emailMatchesStoredProposal } from "@/lib/proposal-share-id";

export function ProposalSendDialog({
  result,
  initialName,
  initialEmail,
  preparedBy,
  onClose,
}: {
  result: PublishResult;
  initialName: string;
  initialEmail: string;
  preparedBy: string;
  onClose: () => void;
}) {
  const titleId = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const [customerName, setCustomerName] = useState(initialName);
  const [customerEmail, setCustomerEmail] = useState(initialEmail);
  const [preparerNote, setPreparerNote] = useState("");
  const [notice, setNotice] = useState(result.emailEnabled ? "" : NOTHING_SENT_NOTICE);
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState(false);

  const html = useMemo(
    () =>
      renderProposalEmail({
        customerName,
        preparerNote,
        proposalUrl: result.url,
        calendlyUrl: result.calendlyUrl,
        assetBaseUrl: result.assetBaseUrl,
      }),
    [customerName, preparerNote, result],
  );

  const previewRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    nameRef.current?.focus();
  }, []);

  useEffect(() => {
    const box = previewRef.current;
    const frame = frameRef.current;
    if (!box || !frame) return;

    const fit = () => {
      const doc = frame.contentDocument?.documentElement;
      const contentHeight = Math.max(doc?.scrollHeight ?? 0, 1600);
      const contentWidth = Math.max(doc?.scrollWidth ?? 0, frame.scrollWidth, 700);
      const narrow = window.matchMedia("(max-width: 639px)").matches;
      const scale = narrow ? Math.min(1, box.clientWidth / contentWidth) : 1;
      frame.style.width = narrow ? `${contentWidth}px` : "";
      box.style.setProperty("--email-scale", String(scale || 1));
      box.style.setProperty("--email-height", `${contentHeight}px`);
    };

    frame.addEventListener("load", fit);
    window.addEventListener("resize", fit);
    fit();
    return () => {
      frame.removeEventListener("load", fit);
      window.removeEventListener("resize", fit);
    };
  }, [html]);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onCloseRef.current();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function onSend() {
    if (
      !emailMatchesStoredProposal(
        { clientName: initialName, clientEmail: initialEmail },
        { customerName, customerEmail },
      )
    ) {
      const owner = initialName.trim() || "the saved customer";
      setNotice(
        `This link belongs to ${owner}. Close this window and press Send to create a new link.`,
      );
      return;
    }
    setSending(true);
    try {
      const response = await sendProposalEmail({
        data: { id: result.id, customerName, customerEmail, preparerNote, preparedBy },
      });
      setNotice(response.sent ? "Email sent." : response.notice || NOTHING_SENT_NOTICE);
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      setNotice(message || "Email could not be sent.");
    } finally {
      setSending(false);
    }
  }

  async function onCopy() {
    try {
      await navigator.clipboard.writeText(result.url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="no-print fixed inset-0 z-50 flex bg-ink/50 max-sm:overflow-hidden">
      <button type="button" className="hidden min-w-0 flex-1 sm:block" aria-label="Close" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex h-dvh w-full max-h-dvh flex-col overflow-hidden bg-card sm:h-full sm:w-[32rem] sm:overflow-y-auto sm:border-l sm:border-line sm:p-5 sm:shadow-lg"
      >
        <div className="flex items-start justify-between gap-4 max-sm:shrink-0 max-sm:px-4 max-sm:pt-[max(1rem,env(safe-area-inset-top))] max-sm:pb-3">
          <div className="min-w-0">
            <h2 id={titleId} className="font-display text-2xl font-semibold">
              Send proposal
            </h2>
            <p className="mt-1 text-sm text-muted">From {result.fromAddress}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg border border-line px-3 py-2 text-sm"
          >
            Close
          </button>
        </div>

        <div className="max-sm:min-h-0 max-sm:flex-1 max-sm:overflow-x-hidden max-sm:overflow-y-auto max-sm:px-4 max-sm:pb-4">
          <div className="mt-4 grid gap-3 max-sm:mt-0 sm:grid-cols-2">
            <label className="block text-sm font-medium">
              Customer name
              <input
                ref={nameRef}
                value={customerName}
                onChange={(event) => setCustomerName(event.target.value)}
                className="mt-1 w-full min-w-0 rounded-lg border border-line bg-card px-3 py-2 font-normal max-sm:text-base"
              />
            </label>
            <label className="block text-sm font-medium">
              Customer email
              <input
                type="email"
                value={customerEmail}
                onChange={(event) => setCustomerEmail(event.target.value)}
                className="mt-1 w-full min-w-0 rounded-lg border border-line bg-card px-3 py-2 font-normal max-sm:text-base"
              />
            </label>
          </div>
          <label className="mt-3 block text-sm font-medium">
            Preparer note
            <input
              value={preparerNote}
              maxLength={280}
              onChange={(event) => setPreparerNote(event.target.value.replace(/[\r\n]+/g, " "))}
              placeholder="One line for the customer"
              className="mt-1 w-full min-w-0 rounded-lg border border-line bg-card px-3 py-2 font-normal max-sm:text-base"
            />
          </label>
          <label className="mt-3 block text-sm font-medium">
            Proposal link
            <span className="mt-1 flex min-w-0 gap-2">
              <input
                readOnly
                value={result.url}
                className="min-w-0 flex-1 rounded-lg border border-line bg-paper px-3 py-2 font-normal max-sm:text-base"
              />
              <button
                type="button"
                onClick={() => void onCopy()}
                className="shrink-0 rounded-lg border border-line px-3 py-2 text-sm"
              >
                {copied ? "Copied" : "Copy"}
              </button>
            </span>
          </label>

          {notice ? (
            <p
              role="status"
              className="mt-4 rounded-lg border border-accent bg-paper px-3 py-2 text-sm font-semibold"
            >
              {notice}
              {!result.emailEnabled && notice === NOTHING_SENT_NOTICE
                ? " Email sending is turned off."
                : ""}
            </p>
          ) : null}

          <div className="mt-4 flex flex-wrap gap-2 max-sm:hidden">
            <button
              type="button"
              disabled={sending}
              onClick={() => void onSend()}
              className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-ink disabled:opacity-60"
            >
              {sending ? "Sending…" : "Send email"}
            </button>
          </div>

          <h3 className="mt-6 font-display text-lg font-semibold">Rendered message</h3>
          <div ref={previewRef} className="send-email-frame mt-2">
            <iframe
              ref={frameRef}
              title="Rendered proposal email"
              srcDoc={html}
              className="w-full rounded-lg border border-line bg-[#F0EFEE] sm:h-[28rem]"
            />
          </div>
        </div>

        <div className="shrink-0 border-t border-line bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:hidden">
          <button
            type="button"
            disabled={sending}
            onClick={() => void onSend()}
            className="w-full rounded-lg bg-accent px-4 py-3 text-sm font-semibold text-accent-ink disabled:opacity-60"
          >
            {sending ? "Sending…" : "Send email"}
          </button>
        </div>
      </div>
    </div>
  );
}
