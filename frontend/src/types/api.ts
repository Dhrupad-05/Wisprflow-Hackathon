/**
 * Types for the existing FastAPI contract (services/api/main.py).
 * Nothing here invents a field: every property is one the server really sends.
 */

export type TurnTrigger = "typed" | "end_word" | "pause" | "tap";

export type DialogState =
  | "IDLE"
  | "ROUTING"
  | "NARROWING"
  | "PORTAL_OPEN"
  | "FORM_FILLING"
  | "CONFIRMING_FIELD"
  | "CONFIRMING_INTENT"
  | "CONFIRMING"
  | "SUBMITTED"
  | "CANCELLED";

export interface ProgressField {
  type: string;
  sensitive: boolean;
  index: number;
  total: number;
}

export interface Progress {
  step: number;
  total: number;
  state: DialogState;
  field: ProgressField;
}

export interface Choice {
  id: string;
  label: string;
  type?: string;
  url?: string;
}

export interface SessionStart {
  session_id: string;
  consent_text: string;
  prompt_text: string;
  state: DialogState;
  progress: Progress;
  choices: Choice[];
}

export interface TurnAction {
  type:
    | "OPEN_PORTAL"
    | "OPEN_SITE"
    | "FILL_FIELD"
    | "AWAIT_USER_INPUT"
    | "SHOW_SUMMARY"
    | "SUBMIT"
    | (string & {});
  portal?: string;
  portal_id?: string;
  field?: string;
  value?: string | number;
  url?: string;
  title?: string;
  mode?: "fill" | "guide";
  masked_summary?: string;
}

export interface TurnResponse {
  prompt_text: string;
  state: DialogState;
  actions: TurnAction[];
  prompt_lang: string;
  masked_summary: string | null;
  field_type: string;
  progress: Progress;
  choices: Choice[];
  readback: string | null;
}

export interface TurnRequest {
  session_id: string;
  transcript: string;
  lang_hint?: string;
  private_mode?: boolean;
  trigger?: TurnTrigger;
}

export interface PortalField {
  id: string;
  type: string;
  sensitive?: boolean;
  voice_allowed?: boolean;
  len?: number;
  min?: number;
  max?: number;
  labels?: Record<string, string>;
}

export interface PortalMeta {
  id: string;
  domain?: string;
  service?: string;
  bank?: string;
  title: string;
  url: string;
  mock_url?: string;
  official_url?: string;
  login_required?: boolean;
  fillable?: boolean;
  notes?: string;
  fields: PortalField[];
}

export interface HelperStep {
  label: string;
  type: string;
  sensitive: boolean;
  filled: boolean;
}

export interface HelperSheet {
  title: string;
  language: string;
  state: DialogState;
  step: number;
  url: string;
  steps: HelperStep[];
}

export interface LogEvent {
  state: DialogState;
  heard: string;
  prompt: string;
}

export interface SessionLog {
  session_id: string;
  events: LogEvent[];
  private_mode: boolean;
}

export interface ProviderState {
  configured: boolean;
  status: "ready" | "configured" | "loading" | "unavailable" | "browser" | string;
  last_success: number | null;
}

export interface WhisperHealth {
  installed: boolean;
  status: string;
  model?: string;
  error?: string | null;
}

export interface Health {
  status: string;
  demo_mode: boolean;
  voice_ready: boolean;
  voice_loading: boolean;
  stt: Record<string, boolean | string>;
  stt_ready: string[];
  stt_providers: Record<string, ProviderState>;
  whisper: WhisperHealth;
  stt_order: string[];
  llm: Record<string, boolean>;
  tts: Record<string, boolean>;
  tts_providers: Record<string, ProviderState & { configured: boolean }>;
  browser_voice: boolean;
  locales: LocaleCapabilities;
  site_mode: "mock" | "live" | string;
}

export interface LocaleInfo {
  code: string;
  name: string;
  stt: boolean;
  stt_codes: string[];
  ui: boolean;
  tts: string | null;
  read_aloud: "browser" | "unavailable";
  fully_supported: boolean;
  selectable: boolean;
  notes: string;
}

export interface LocaleCapabilities {
  stt: string[];
  ui: string[];
  tts: string[];
  locales: LocaleInfo[];
  note: string;
}

export interface SttResult {
  text: string;
  detected_language: string | null;
  adapter: string;
  error_code: string | null;
  errors: Array<{ adapter: string; error: string }>;
  tried: string[];
  attempts: Array<{ adapter: string; error?: string; latency_ms: number }>;
  latency_ms: number | null;
  total_latency_ms: number;
  server_engine_ready?: boolean;
  whisper?: WhisperHealth;
}
