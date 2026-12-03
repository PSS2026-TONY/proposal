import { useEffect, useId, useMemo, useRef, useState } from "react";
import { NOTHING_SENT_NOTICE, renderProposalEmail } from "@/lib/proposal-email";
import { sendProposalEmail, type PublishResult } from "@/lib/proposal-share.functions";

export function ProposalSendDialog({
  result,
  initialName,
  initialEmail,
  onClose,
}: {
  result: PublishResult;
  initialName: string;
  initialEmail: string;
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

  useEffect(() => {
    nameRef.current?.focus();
  }, []);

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
    setSending(true);
    try {
      const response = await sendProposalEmail({
        data: { id: result.id, customerName, customerEmail, preparerNote },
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
    <div className="no-print fixed inset-0 z-50 flex bg-ink/50">
      <button type="button" className="hidden min-w-0 flex-1 md:block" aria-label="Close" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex h-full w-full flex-col overflow-y-auto bg-card p-5 shadow-lg md:w-[28rem] md:border-l md:border-line"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id={titleId} className="font-display text-2xl font-semibold">
              Send proposal
            </h2>
            <p className="mt-1 text-sm text-muted">From {result.fromAddress}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-line px-3 py-2 text-sm"
          >
            Close
          </button>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            Customer name
            <input
              ref={nameRef}
              value={customerName}
              onChange={(event) => setCustomerName(event.target.value)}
              className="mt-1 w-full rounded-lg border border-line bg-card px-3 py-2 font-normal"
            />
          </label>
          <label className="block text-sm font-medium">
            Customer email
            <input
              type="email"
              value={customerEmail}
              onChange={(event) => setCustomerEmail(event.target.value)}
              className="mt-1 w-full rounded-lg border border-line bg-card px-3 py-2 font-normal"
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
            className="mt-1 w-full rounded-lg border border-line bg-card px-3 py-2 font-normal"
          />
        </label>
        <label className="mt-3 block text-sm font-medium">
          Proposal link
          <span className="mt-1 flex gap-2">
            <input
              readOnly
              value={result.url}
              className="min-w-0 flex-1 rounded-lg border border-line bg-paper px-3 py-2 font-normal"
            />
            <button
              type="button"
              onClick={() => void onCopy()}
              className="rounded-lg border border-line px-3 py-2 text-sm"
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

        <div className="mt-4 flex flex-wrap gap-2">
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
        <iframe
          title="Rendered proposal email"
          srcDoc={html}
          className="mt-2 min-h-80 w-full flex-1 rounded-lg border border-line bg-[#F0EFEE]"
        />
      </div>
    </div>
  );
}
