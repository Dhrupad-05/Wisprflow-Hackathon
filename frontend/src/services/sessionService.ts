import type {
  HelperSheet,
  PortalMeta,
  SessionLog,
  SessionStart,
  TurnRequest,
  TurnResponse,
} from "../types/api";
import { apiGet, apiPost } from "./apiClient";

/** Existing session routes. No new backend endpoints are introduced. */

export function startSession(payload: {
  lang_hint: string;
  private_mode: boolean;
}): Promise<SessionStart> {
  return apiPost<SessionStart>("/v1/session", payload, 12000);
}

export function sendTurn(payload: TurnRequest): Promise<TurnResponse> {
  return apiPost<TurnResponse>("/v1/turn", payload, 20000);
}

export function wipeSession(sessionId: string): Promise<{ wiped: boolean }> {
  return apiPost<{ wiped: boolean }>(`/v1/session/${sessionId}/wipe`, {}, 8000);
}

export function fetchSessionLog(sessionId: string): Promise<SessionLog> {
  return apiGet<SessionLog>(`/v1/session/${sessionId}/log`, 10000);
}

export function fetchHelperSheet(sessionId: string): Promise<HelperSheet> {
  return apiGet<HelperSheet>(`/v1/session/${sessionId}/helper`, 10000);
}

export function fetchPortal(portalId: string): Promise<PortalMeta> {
  return apiGet<PortalMeta>(`/v1/portals/${encodeURIComponent(portalId)}`, 10000);
}
