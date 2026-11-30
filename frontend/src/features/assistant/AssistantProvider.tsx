import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  type ReactNode,
} from "react";
import { appReducer, initialState } from "../../app/appReducer";
import { useHealth } from "../../hooks/useHealth";
import { useLocalization, type LanguageCode } from "../../hooks/useLocalization";
import { loadSiteOpenModule } from "../../services/runtimeModules";
import {
  fetchHelperSheet,
  fetchSessionLog,
  sendTurn as sendTurnApi,
  startSession as startSessionApi,
  wipeSession,
} from "../../services/sessionService";
import type {
  HelperSheet,
  SessionLog,
  TurnAction,
  TurnResponse,
  TurnTrigger,
} from "../../types/api";
import { fill } from "../../utils/copy";
import { maskDigits } from "../../utils/mask";
import { usePortalController, type PortalController } from "../portal/usePortalController";
import { useVoiceEngine, type VoiceEngine } from "../voice/useVoiceEngine";

/**
 * Single application controller.
 *
 * The dialog state machine, the demo portal bridge and the voice engine are
 * wired here once so no component owns a microphone, a fetch loop or a copy of
 * the conversation state.
 */
function useAssistantController() {
  const localization = useLocalization();
  const health = useHealth();
  const [state, dispatch] = useReducer(appReducer, initialState);
  const portal = usePortalController();

  const stateRef = useRef(state);
  stateRef.current = state;
  const copyRef = useRef(localization.copy);
  copyRef.current = localization.copy;
  const langRef = useRef(localization.lang);
  langRef.current = localization.lang;
  const ackRef = useRef<{ ok: boolean } | null>(null);
  const openSiteRef = useRef<{ url: string; title: string } | null>(null);
  const voiceRef = useRef<VoiceEngine | null>(null);

  const setStatus = useCallback((text: string) => {
    dispatch({ type: "status", status: text });
  }, []);

  const setHeard = useCallback((text: string) => {
    dispatch({ type: "heard", text: maskDigits(text, stateRef.current.privateMode) });
  }, []);

  const openSite = useCallback(async (action: TurnAction) => {
    const { absoluteSiteUrl, needsOpenSiteFallback } = await loadSiteOpenModule();
    const url = absoluteSiteUrl(action.url ?? "", window.location.origin);
    if (!url) return;
    const title = action.title ?? "site";
    const ack = { ok: false };
    ackRef.current = ack;
    openSiteRef.current = { url, title };
    window.postMessage(
      {
        source: "bolo-sahayak",
        type: "OPEN_SITE",
        url,
        portal_id: action.portal_id,
        mode: action.mode,
      },
      window.location.origin
    );
    // The extension is the preferred path; this only covers a blocked popup.
    window.setTimeout(() => {
      if (ack.ok) return;
      const popup = window.open(url, "_blank", "noopener");
      if (needsOpenSiteFallback(ack, popup)) dispatch({ type: "open_site", url, title });
    }, 700);
  }, []);

  const handleActions = useCallback(
    (actions: TurnAction[], prompt: string) => {
      const privacyPending = /is anyone near/i.test(prompt);
      dispatch({ type: "privacy", pending: privacyPending });
      for (const action of actions) {
        switch (action.type) {
          case "OPEN_PORTAL":
            if (action.portal) void portal.openPortal(action.portal);
            break;
          case "OPEN_SITE":
            void openSite(action);
            break;
          case "FILL_FIELD":
            portal.postToPortal(action);
            break;
          case "AWAIT_USER_INPUT":
            if (action.field) {
              dispatch({ type: "await_input", field: action.field });
              portal.focusSensitive(action.field);
            }
            break;
          case "SHOW_SUMMARY":
            dispatch({ type: "summary", summary: action.masked_summary ?? "" });
            break;
          case "SUBMIT":
            portal.submitInPortal(action);
            dispatch({ type: "submitted" });
            break;
          default:
            break;
        }
      }
    },
    [openSite, portal]
  );

  const send = useCallback(
    async (rawText: string, trigger: TurnTrigger = "typed") => {
      const text = rawText.trim();
      const current = stateRef.current;
      if (!current.sessionId || !text || current.processing) return;
      voiceRef.current?.stopSpeaking();
      dispatch({
        type: "turn_started",
        text: maskDigits(text, current.privateMode),
        processing: copyRef.current.processing ?? "",
      });
      try {
        const result: TurnResponse = await sendTurnApi({
          session_id: current.sessionId,
          transcript: text,
          lang_hint: langRef.current,
          private_mode: current.privateMode,
          trigger,
        });
        if (result.prompt_lang && result.prompt_lang !== langRef.current) {
          localization.setLanguage(result.prompt_lang as LanguageCode);
          dispatch({
            type: "lang_note",
            text: fill(copyRef.current.lang_detected ?? "", {
              language: result.prompt_lang.toUpperCase(),
            }),
          });
        }
        dispatch({
          type: "turn_succeeded",
          result,
          heard: maskDigits(text, current.privateMode),
          readback: result.readback ?? null,
        });
        handleActions(result.actions ?? [], result.prompt_text);
        void voiceRef.current?.speak(result.prompt_text);
      } catch {
        dispatch({ type: "turn_failed", message: copyRef.current.network_error ?? "" });
      }
    },
    [handleActions, localization]
  );

  const voice = useVoiceEngine({
    active: Boolean(state.sessionId),
    lang: localization.lang,
    fieldType: state.fieldType,
    slow: state.slow,
    bargeIn: state.bargeIn,
    health: health.health,
    ttsConfigured: Boolean(health.health?.tts_providers?.xai_tts?.configured),
    copy: localization.copy,
    processing: state.processing,
    send: (text, trigger) => void send(text, trigger),
    setStatus,
    setHeard,
  });
  voiceRef.current = voice;

  const start = useCallback(async () => {
    dispatch({ type: "session_starting" });
    try {
      const session = await startSessionApi({
        lang_hint: langRef.current,
        private_mode: stateRef.current.privateMode,
      });
      dispatch({
        type: "session_started",
        session,
        greeting: copyRef.current.greeting ?? "",
        ready: copyRef.current.ready ?? "",
      });
      window.postMessage(
        { source: "bolo-sahayak", type: "SESSION", session_id: session.session_id },
        window.location.origin
      );
      void voiceRef.current?.speak(copyRef.current.greeting ?? "");
      void health.refresh();
    } catch {
      dispatch({ type: "session_failed" });
    }
  }, [health]);

  const wipe = useCallback(async () => {
    const sid = stateRef.current.sessionId;
    voiceRef.current?.stopAll();
    portal.reset();
    dispatch({ type: "wiped" });
    if (sid) {
      try {
        await wipeSession(sid);
      } catch {
        // The local session is cleared regardless.
      }
    }
  }, [portal]);

  const retry = useCallback(() => {
    const text = stateRef.current.lastText;
    if (!text) return;
    dispatch({ type: "retry_hidden" });
    void send(text, "typed");
  }, [send]);

  const switchLanguage = useCallback(
    (next: LanguageCode) => {
      if (next === langRef.current) return;
      localization.setLanguage(next);
      dispatch({
        type: "lang_note",
        text: fill(localization.copy.lang_detected ?? "", { language: next.toUpperCase() }),
      });
    },
    [localization]
  );

  const acknowledgeSensitive = useCallback(() => {
    dispatch({ type: "sensitive_done" });
    void send("ho gaya", "tap");
  }, [send]);

  const setPrivateMode = useCallback((value: boolean) => {
    dispatch({ type: "set_private", value });
  }, []);
  const setSlow = useCallback((value: boolean) => {
    dispatch({ type: "set_slow", value });
  }, []);
  const setBargeIn = useCallback((value: boolean) => {
    dispatch({ type: "set_barge", value });
  }, []);
  const toggleNotice = useCallback(() => {
    dispatch({ type: "toggle_notice" });
  }, []);
  const clearOpenSite = useCallback(() => {
    dispatch({ type: "clear_open_site" });
  }, []);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin) return;
      const data = event.data as { type?: string; ok?: boolean } | null;
      if (!data || data.type !== "OPEN_SITE_RESULT") return;
      if (ackRef.current) ackRef.current.ok = Boolean(data.ok);
      if (!data.ok && openSiteRef.current) {
        dispatch({ type: "open_site", ...openSiteRef.current });
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const readyKey = health.health?.stt_ready?.join(",") ?? "";
  useEffect(() => {
    if (readyKey) voice.setEngineFromHealth(readyKey.split(","));
  }, [readyKey, voice]);

  const fetchHelper = useCallback(async (): Promise<HelperSheet | null> => {
    const sid = stateRef.current.sessionId;
    if (!sid) return null;
    return fetchHelperSheet(sid);
  }, []);

  const fetchLog = useCallback(async (): Promise<SessionLog | null> => {
    const sid = stateRef.current.sessionId;
    if (!sid) return null;
    return fetchSessionLog(sid);
  }, []);

  return {
    state,
    copy: localization.copy,
    lang: localization.lang,
    localization,
    health: health.health,
    healthLoading: health.loading,
    healthError: health.error,
    portal,
    voice,
    actions: {
      start,
      send,
      wipe,
      retry,
      switchLanguage,
      acknowledgeSensitive,
      setPrivateMode,
      setSlow,
      setBargeIn,
      toggleNotice,
      clearOpenSite,
      setStatus,
      fetchHelper,
      fetchLog,
    },
  };
}

export type AssistantController = ReturnType<typeof useAssistantController>;

const AssistantContext = createContext<AssistantController | null>(null);

export function AssistantProvider({ children }: { children: ReactNode }) {
  const controller = useAssistantController();
  const value = useMemo(() => controller, [controller]);
  return <AssistantContext.Provider value={value}>{children}</AssistantContext.Provider>;
}

export function useAssistant(): AssistantController {
  const value = useContext(AssistantContext);
  if (!value) throw new Error("useAssistant must be used inside AssistantProvider");
  return value;
}

export type { PortalController };
