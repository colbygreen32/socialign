import { useEffect, useState } from "react";
import type { FeedbackIssueTarget } from "@socialign/shared/types";
import { labelForFeedbackIssueTarget } from "@socialign/shared/feedback-issue-labels";
import { submitFeedbackIssue } from "./feedbackIssue";

export function FeedbackIssueTrigger({
  disabled = false,
  label,
  onClick,
  placement = "top-right"
}: {
  disabled?: boolean;
  label: string;
  onClick: () => void;
  placement?: "top-right" | "bottom-right" | "inline";
}) {
  const placementClass =
    placement === "bottom-right"
      ? " feedback-issue-trigger--bottom-right"
      : placement === "inline"
        ? " feedback-issue-trigger--inline"
        : "";

  return (
    <button
      aria-label={label}
      className={`feedback-issue-trigger${placementClass}`}
      disabled={disabled}
      title={disabled ? "Feedback reporting is unavailable for this session." : label}
      type="button"
      onClick={onClick}
    >
      ?
    </button>
  );
}

export function FeedbackIssueReportModal({
  conversationId,
  onClose,
  target
}: {
  conversationId: string;
  onClose: () => void;
  target: FeedbackIssueTarget;
}) {
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const targetLabel = labelForFeedbackIssueTarget(target);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !submitting) {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, submitting]);

  async function handleSubmit() {
    const trimmed = comment.trim();
    if (!trimmed) {
      setError("Tell us what seems off about this feedback.");
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      await submitFeedbackIssue({ conversationId, target, comment: trimmed });
      setSubmitted(true);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Could not send your feedback.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={submitting ? undefined : onClose} role="presentation">
      <div
        aria-labelledby="feedback-issue-modal-title"
        aria-modal="true"
        className="modal-panel feedback-issue-modal"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <header className="modal-header">
          <div>
            <p className="eyebrow">Feedback quality</p>
            <h3 id="feedback-issue-modal-title">Something look wrong?</h3>
          </div>
          <button
            aria-label="Close feedback issue modal"
            className="modal-close"
            disabled={submitting}
            type="button"
            onClick={onClose}
          >
            Close
          </button>
        </header>

        {submitted ? (
          <div className="feedback-issue-success">
            <p>Thanks — we saved your note about {targetLabel.toLowerCase()}.</p>
            <button className="primary-action" type="button" onClick={onClose}>
              Done
            </button>
          </div>
        ) : (
          <>
            <p className="feedback-issue-target">About: {targetLabel}</p>
            <label className="feedback-issue-field">
              <span>What seems off about this feedback?</span>
              <textarea
                autoFocus
                disabled={submitting}
                placeholder="For example: this tip doesn't match what I said, or the score feels too harsh."
                rows={5}
                value={comment}
                onChange={(event) => setComment(event.target.value)}
              />
            </label>
            {error ? <p className="feedback-issue-error">{error}</p> : null}
            <div className="feedback-issue-actions">
              <button className="primary-action secondary" disabled={submitting} type="button" onClick={onClose}>
                Cancel
              </button>
              <button className="primary-action" disabled={submitting} type="button" onClick={() => void handleSubmit()}>
                {submitting ? "Sending..." : "Send feedback"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
