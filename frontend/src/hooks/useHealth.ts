import { useCallback, useEffect, useRef, useState } from "react";
import { apiGet } from "../services/apiClient";
import type { Health } from "../types/api";

/**
 * `/v1/health` polling.
 *
 * A configured key is not a ready engine, so the chip keeps polling while the
 * server reports `voice_loading` and stops as soon as the state settles.
 */
export function useHealth() {
  const [health, setHealth] = useState<Health | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);

  const refresh = useCallback(async () => {
    try {
      const body = await apiGet<Health>("/v1/health", 6000);
      if (!mounted.current) return;
      setHealth(body);
      setError(null);
    } catch {
      if (!mounted.current) return;
      setError("unreachable");
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void refresh();
    return () => {
      mounted.current = false;
    };
  }, [refresh]);

  useEffect(() => {
    if (!health?.voice_loading) return undefined;
    const timer = window.setTimeout(() => {
      void refresh();
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [health?.voice_loading, health, refresh]);

  return { health, loading, error, refresh };
}
