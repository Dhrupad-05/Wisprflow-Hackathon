import { useEffect, useState } from "react";
import { useAssistant } from "../assistant/AssistantProvider";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import type { HelperSheet } from "../../types/api";
import { buildSummaryPdf } from "./pdf";

/**
 * Service summary / application review.
 *
 * Structurally this is the React Bits Pro "Card 11" invoice layout (line items,
 * totals, status stamp, PDF download) rebuilt natively, because the Pro
 * registry answers 401 without an entitlement. Only real session data is used:
 * the portal metadata and the server's value-free helper sheet.
 */
export function ReviewCard() {
  const { state, copy, actions, portal } = useAssistant();
  const [sheet, setSheet] = useState<HelperSheet | null>(null);
  // Start in the loading state: the review card is only mounted when a summary
  // exists, and its first frame must reserve the final layout.
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const fetchHelper = actions.fetchHelper;
  const visible = state.summaryVisible;

  useEffect(() => {
    if (!visible) return undefined;
    let cancelled = false;
    setLoading(true);
    fetchHelper()
      .then((value) => {
        if (!cancelled) setSheet(value);
      })
      .catch(() => {
        if (!cancelled) setSheet(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [visible, state.dialogState, fetchHelper]);

  if (!visible) return null;

  const submitted = state.submitDone || state.dialogState === "SUBMITTED";
  const status = submitted
    ? copy.review_status_submitted
    : state.dialogState === "CONFIRMING"
      ? copy.review_status_confirming
      : copy.review_status_draft;

  const rows = (sheet?.steps ?? []).map((step) => ({
    label: step.label,
    value: step.filled
      ? step.sensitive
        ? copy.review_value_sensitive
        : copy.review_value_filled
      : copy.review_value_pending,
  }));

  const progress = state.progress ? `${state.progress.step} / ${state.progress.total}` : "1 / 4";
  const service = (portal.portal?.service ?? "").replaceAll("_", " ");
  // Two fixed rows plus one per registry field, so the skeleton reserves the
  // exact final height instead of guessing.
  const skeletonRows = 2 + (state.progress?.field?.total ?? 0);

  const download = async () => {
    setDownloading(true);
    setNotice(null);
    try {
      const blob = await buildSummaryPdf({
        title: copy.review_title,
        portal: portal.portal?.title ?? copy.portal,
        service,
        progress: `${copy.review_progress}: ${progress}`,
        status,
        rows: [
          { label: copy.review_service, value: service || "—" },
          { label: copy.review_portal, value: portal.portal?.title ?? copy.portal },
          ...rows,
        ],
        summary: state.summary ?? "",
        privacy: copy.review_privacy,
        generated: `${copy.review_generated}: ${new Date().toLocaleString()}`,
        demoLabel: copy.review_demo_stamp,
        brandMark: copy.brand_mark,
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `bolo-sahayak-summary-${new Date().toISOString().slice(0, 10)}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      setNotice(copy.review_downloaded);
    } catch {
      setNotice(copy.review_preparing);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <section className="card review" aria-label={copy.review_title} data-testid="review-card">
      <div className="review__head">
        <div>
          <h2 className="review__title">{copy.review_title}</h2>
          <p className="review__note">{copy.review_subtitle}</p>
        </div>
        <Badge tone={submitted ? "sage" : "cream"}>{copy.review_demo_stamp}</Badge>
      </div>

      {loading ? (
        <>
          <p className="sr-only" role="status" aria-live="polite">
            {copy.review_preparing}
          </p>
          <dl className="review__rows" data-testid="review-rows">
            {Array.from({ length: skeletonRows }).map((_, index) => (
              <div className="review__row" key={index}>
                <dt>
                  <span className="skeleton__line skeleton__line--label" />
                </dt>
                <dd>
                  <span className="skeleton__line skeleton__line--value" />
                </dd>
              </div>
            ))}
          </dl>
        </>
      ) : (
        <dl className="review__rows" data-testid="review-rows">
          <div className="review__row">
            <dt>{copy.review_service}</dt>
            <dd>{service || "—"}</dd>
          </div>
          <div className="review__row">
            <dt>{copy.review_portal}</dt>
            <dd>{portal.portal?.title ?? copy.portal}</dd>
          </div>
          {rows.map((row) => (
            <div className="review__row" key={row.label}>
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="review__total">
        <span>{copy.review_progress}</span>
        <span>{progress}</span>
      </div>

      <p className="review__status" data-submitted={submitted}>
        {status}
      </p>

      <Button variant="primary" block onClick={() => void download()} disabled={downloading}>
        {downloading ? copy.review_preparing : copy.review_download}
      </Button>
      <p className="review__privacy">{copy.review_privacy}</p>
      {notice ? (
        <p className="review__note" role="status">
          {notice}
        </p>
      ) : null}
    </section>
  );
}
