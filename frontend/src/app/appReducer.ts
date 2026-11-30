import type { Choice, Progress, SessionStart, TurnResponse } from "../types/api";

export type Phase = "consent" | "session";

export interface AppState {
  phase: Phase;
  sessionId: string | null;
  starting: boolean;
  startError: string | null;
  prompt: string;
  heard: string;
  /** Raw dialog state, mirrored to the live status region. */
  status: string;
  dialogState: string;
  progress: Progress | null;
  choices: Choice[];
  fieldType: string;
  readback: string | null;
  processing: boolean;
  privateMode: boolean;
  slow: boolean;
  bargeIn: boolean;
  summary: string | null;
  summaryVisible: boolean;
  submitDone: boolean;
  turnError: string | null;
  lastText: string | null;
  sensitiveField: string | null;
  sensitiveDone: boolean;
  privacyPending: boolean;
  openSite: { url: string; title: string } | null;
  langNote: string;
  noticeOpen: boolean;
}

export const initialState: AppState = {
  phase: "consent",
  sessionId: null,
  starting: false,
  startError: null,
  prompt: "",
  heard: "",
  status: "",
  dialogState: "IDLE",
  progress: null,
  choices: [],
  fieldType: "short",
  readback: null,
  processing: false,
  privateMode: false,
  slow: false,
  bargeIn: true,
  summary: null,
  summaryVisible: false,
  submitDone: false,
  turnError: null,
  lastText: null,
  sensitiveField: null,
  sensitiveDone: false,
  privacyPending: false,
  openSite: null,
  langNote: "",
  noticeOpen: true,
};

export type AppAction =
  | { type: "session_starting" }
  | { type: "session_failed" }
  | { type: "session_started"; session: SessionStart; greeting: string; ready: string }
  | { type: "turn_started"; text: string; processing: string }
  | { type: "turn_succeeded"; result: TurnResponse; heard: string; readback: string | null }
  | { type: "turn_failed"; message: string }
  | { type: "status"; status: string }
  | { type: "heard"; text: string }
  | { type: "retry_hidden" }
  | { type: "await_input"; field: string }
  | { type: "sensitive_done" }
  | { type: "summary"; summary: string }
  | { type: "submitted" }
  | { type: "open_site"; url: string; title: string }
  | { type: "clear_open_site" }
  | { type: "privacy"; pending: boolean }
  | { type: "set_private"; value: boolean }
  | { type: "set_slow"; value: boolean }
  | { type: "set_barge"; value: boolean }
  | { type: "lang_note"; text: string }
  | { type: "toggle_notice" }
  | { type: "wiped" };

export function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case "session_starting":
      return { ...state, starting: true, startError: null };
    case "session_failed":
      return { ...state, starting: false, startError: "network_error" };
    case "session_started":
      return {
        ...initialState,
        phase: "session",
        starting: false,
        sessionId: action.session.session_id,
        prompt: action.greeting,
        status: action.session.state,
        dialogState: action.session.state,
        progress: action.session.progress,
        choices: action.session.choices ?? [],
        noticeOpen: true,
      };
    case "turn_started":
      return {
        ...state,
        processing: true,
        heard: action.text,
        status: action.processing,
        turnError: null,
        lastText: null,
        openSite: null,
        sensitiveDone: false,
      };
    case "turn_succeeded":
      return {
        ...state,
        processing: false,
        prompt: action.result.prompt_text,
        status: action.result.state,
        dialogState: action.result.state,
        progress: action.result.progress,
        choices: action.result.choices ?? [],
        fieldType:
          action.result.progress?.field?.type || action.result.field_type || state.fieldType,
        readback: action.readback,
        heard: action.heard,
        lastText: null,
      };
    case "turn_failed":
      return {
        ...state,
        processing: false,
        status: action.message,
        turnError: action.message,
        lastText: state.heard || null,
      };
    case "status":
      return { ...state, status: action.status };
    case "heard":
      return { ...state, heard: action.text };
    case "retry_hidden":
      return { ...state, lastText: null, turnError: null };
    case "await_input":
      return {
        ...state,
        sensitiveField: action.field,
        sensitiveDone: action.field !== "" ? true : state.sensitiveDone,
      };
    case "sensitive_done":
      return { ...state, sensitiveDone: false, sensitiveField: null };
    case "summary":
      return { ...state, summary: action.summary, summaryVisible: true };
    case "submitted":
      return { ...state, submitDone: true, summaryVisible: true };
    case "open_site":
      return { ...state, openSite: { url: action.url, title: action.title } };
    case "clear_open_site":
      return { ...state, openSite: null };
    case "privacy":
      return { ...state, privacyPending: action.pending };
    case "set_private":
      return { ...state, privateMode: action.value };
    case "set_slow":
      return { ...state, slow: action.value };
    case "set_barge":
      return { ...state, bargeIn: action.value };
    case "lang_note":
      return { ...state, langNote: action.text };
    case "toggle_notice":
      return { ...state, noticeOpen: !state.noticeOpen };
    case "wiped":
      return { ...initialState, privateMode: false, slow: false, bargeIn: true };
    default:
      return state;
  }
}
