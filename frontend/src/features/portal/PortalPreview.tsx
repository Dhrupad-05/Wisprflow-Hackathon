import { useAssistant } from "../assistant/AssistantProvider";
import { Skeleton } from "../../components/ui/Skeleton";
import { ErrorState } from "../../components/feedback/ErrorState";
import { Badge } from "../../components/ui/Badge";

/**
 * The demo portal keeps the existing postMessage bridge contract: same-origin
 * only, field actions only, and the frame's height is reserved before it loads.
 *
 * The frame stays mounted (hidden until a portal exists): the postMessage
 * queue, the reserved 520px box and the `#portal-frame` DOM contract all need
 * one stable element, not one per portal.
 */
export function PortalPreview() {
  const { portal, copy } = useAssistant();
  const meta = portal.portal;

  return (
    <section className="card portal" aria-label="Portal">
      <div className="portal__head">
        <h2 className="portal__title" id="portal-title">
          {copy.portal}
        </h2>
        <Badge tone="cream">{copy.demo}</Badge>
      </div>

      <div className="portal__frame-wrap">
        <iframe
          id="portal-frame"
          ref={portal.registerFrame}
          title="Demo portal"
          className="portal__frame"
          src={meta?.url}
          onLoad={portal.onFrameLoad}
          loading="lazy"
          hidden={!meta}
        />

        {portal.loading ? (
          <div className="portal__overlay" data-testid="portal-skeleton">
            <Skeleton height={520} rounded={0} label={copy.portal_loading} />
          </div>
        ) : portal.error ? (
          <div className="portal__overlay">
            <ErrorState message={copy.network_error} />
          </div>
        ) : meta ? null : (
          <div className="portal__empty" id="portal-empty">
            {copy.portal_waiting}
          </div>
        )}
      </div>

      {meta ? (
        <div className="portal__meta">
          <p className="portal__name">{meta.title}</p>
          <p className="portal__note">{meta.notes}</p>
        </div>
      ) : null}
    </section>
  );
}
