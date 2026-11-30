import { useCallback, useRef, useState } from "react";
import { fetchPortal } from "../../services/sessionService";
import type { PortalMeta, TurnAction } from "../../types/api";

/**
 * Owns the demo-portal iframe: metadata fetch, the postMessage bridge and the
 * queue of field actions that arrive before the frame has loaded.
 */
export function usePortalController() {
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const queueRef = useRef<TurnAction[]>([]);
  const loadedRef = useRef(false);
  const portalIdRef = useRef<string | null>(null);
  const sensitiveRef = useRef<string | null>(null);

  const [portal, setPortal] = useState<PortalMeta | null>(null);
  const [portalId, setPortalId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const registerFrame = useCallback((element: HTMLIFrameElement | null) => {
    frameRef.current = element;
    loadedRef.current = false;
  }, []);

  const postToPortal = useCallback((action: TurnAction) => {
    if (!loadedRef.current) {
      queueRef.current.push(action);
      return;
    }
    frameRef.current?.contentWindow?.postMessage(action, window.location.origin);
  }, []);

  const focusSensitive = useCallback((fieldId: string | null) => {
    sensitiveRef.current = fieldId;
    if (!fieldId) return;
    try {
      const doc = frameRef.current?.contentDocument;
      const input = doc?.querySelector<HTMLElement>(`[data-field="${fieldId}"]`);
      if (input && input.offsetParent === null) {
        // Walk the demo portal's steps so the user types into a visible field.
        doc?.querySelector<HTMLButtonElement>("form[data-step='details'] button")?.click();
        doc?.querySelector<HTMLButtonElement>("[data-step='review'] button")?.click();
      }
      input?.focus({ preventScroll: true });
      input?.classList.add("sensitive-focus");
    } catch {
      // A cross-origin deployment relies on the portal's own focus handling.
    }
  }, []);

  const onFrameLoad = useCallback(() => {
    loadedRef.current = true;
    const queued = queueRef.current.splice(0);
    queued.forEach(postToPortal);
    focusSensitive(sensitiveRef.current);
  }, [focusSensitive, postToPortal]);

  const openPortal = useCallback(
    async (id: string) => {
      if (!id || portalIdRef.current === id) return;
      portalIdRef.current = id;
      setPortalId(id);
      setLoading(true);
      setError(false);
      queueRef.current = [];
      loadedRef.current = false;
      try {
        const meta = await fetchPortal(id);
        setPortal(meta);
      } catch {
        setPortal(null);
        setError(true);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const submitInPortal = useCallback((action: TurnAction) => {
    try {
      const button = frameRef.current?.contentDocument?.querySelector<HTMLButtonElement>(
        "form[data-step='otp'] button"
      );
      if (button) {
        button.click();
        return true;
      }
    } catch {
      // Fall back to the bridge message below.
    }
    postToPortal(action);
    return false;
  }, [postToPortal]);

  const reset = useCallback(() => {
    portalIdRef.current = null;
    sensitiveRef.current = null;
    queueRef.current = [];
    loadedRef.current = false;
    setPortal(null);
    setPortalId(null);
    setLoading(false);
    setError(false);
  }, []);

  return {
    portal,
    portalId,
    loading,
    error,
    frameRef,
    registerFrame,
    onFrameLoad,
    openPortal,
    postToPortal,
    focusSensitive,
    submitInPortal,
    reset,
  };
}

export type PortalController = ReturnType<typeof usePortalController>;
