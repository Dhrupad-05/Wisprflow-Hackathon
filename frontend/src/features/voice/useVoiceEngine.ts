import { useCallback, useEffect, useRef, useState } from "react";
import {
  loadAudioModule,
  loadBargeInModule,
  loadEndpointingModule,
  loadSttPolicyModule,
  loadVadModule,
} from "../../services/runtimeModules";
import { synthesize, transcribe } from "../../services/speechService";
import type { Health, SttResult } from "../../types/api";
import type { Copy } from "../../utils/copy";

/**
 * Voice orchestration.
 *
 * Every microphone channel in the app is owned here — answer capture, the
 * barge-in monitor, the browser recogniser and the mic test — so two sessions
 * can never fight over the device. The rules are the ones the existing tests
 * and docs describe: energy endpointing, a single banner, no second recogniser
 * while the server still has an engine, and a full teardown on every stop.
 */

const HARD_MAX_MS = 30000;
const LANGS: Record<string, string> = { en: "en-IN", hi: "hi-IN", bn: "bn-IN" };

export type MicState = "idle" | "listening" | "thinking" | "error" | "unavailable";
export type EngineKind =
  | "wispr"
  | "whisper"
  | "xai"
  | "server"
  | "web"
  | "text"
  | "typed"
  | "demo";
export type VoiceTrigger = "typed" | "end_word" | "pause" | "tap";

export interface MicNote {
  text: string;
  tone: "info" | "error";
}

interface VoiceConfig {
  active: boolean;
  lang: string;
  fieldType: string;
  slow: boolean;
  bargeIn: boolean;
  health: Health | null;
  ttsConfigured: boolean;
  copy: Copy;
  processing: boolean;
  send: (text: string, trigger: VoiceTrigger) => void;
  setStatus: (text: string) => void;
  setHeard: (text: string) => void;
}

interface CaptureController {
  stop(options?: { discard?: boolean }): Promise<Blob | null>;
  cancel(): Promise<void>;
}

interface Vad {
  feed(level: number): { started: boolean; ended: boolean };
}

interface Endpoint {
  begin(options: { fieldType: string; language: string }): void;
  partial(text: string): { text: string };
  update(text: string, confidence?: number): void;
  cancel(): void;
}

interface Monitor {
  gate: { arm(): number; disarm(): void; feed(level: number): { interrupt: boolean } };
  capture: CaptureController | null;
  onLevel: ((level: number) => void) | null;
}

interface Modules {
  audio: Awaited<ReturnType<typeof loadAudioModule>>;
  vad: Awaited<ReturnType<typeof loadVadModule>>;
  endpointing: Awaited<ReturnType<typeof loadEndpointingModule>>;
  bargein: Awaited<ReturnType<typeof loadBargeInModule>>;
  policy: Awaited<ReturnType<typeof loadSttPolicyModule>>;
}

interface SttSummary {
  adapter: string;
  error_code: string | null;
  errors: Array<{ adapter: string; error: string }>;
  tried: string[];
  textLength: number;
  at: string;
}

/* Minimal Web Speech typings: the DOM lib does not ship them. */
interface RecognitionAlternative {
  transcript: string;
  confidence: number;
}
interface RecognitionResult {
  readonly length: number;
  [index: number]: RecognitionAlternative;
}
interface RecognitionResultList {
  readonly length: number;
  [index: number]: RecognitionResult;
}
interface RecognitionEvent {
  resultIndex: number;
  results: RecognitionResultList;
}
interface Recognition {
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  lang: string;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | undefined {
  const scope = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
}

export function useVoiceEngine(config: VoiceConfig) {
  const configRef = useRef(config);
  configRef.current = config;

  const [micState, setMicState] = useState<MicState>("idle");
  const [engine, setEngine] = useState<EngineKind>("demo");
  const [speaking, setSpeaking] = useState(false);
  const [liveVisible, setLiveVisible] = useState(false);
  const [liveText, setLiveText] = useState("");
  const [micNote, setMicNote] = useState<MicNote>({ text: "", tone: "info" });
  const [micDetail, setMicDetail] = useState("");
  const [micTestNote, setMicTestNote] = useState<string | null>(null);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [devices, setDevices] = useState<Array<{ id: string; label: string }>>([]);
  const [deviceId, setDeviceId] = useState("default");
  const [lastStt, setLastStt] = useState<SttSummary | null>(null);
  const [lastSpeechError, setLastSpeechError] = useState<string | null>(null);

  const modulesRef = useRef<Modules | null>(null);
  const captureRef = useRef<CaptureController | null>(null);
  const endpointRef = useRef<Endpoint | null>(null);
  const vadRef = useRef<Vad | null>(null);
  const recognitionRef = useRef<Recognition | null>(null);
  const speechRef = useRef<HTMLAudioElement | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const monitorRef = useRef<Monitor | null>(null);
  const speakingRef = useRef(false);
  const ttsFailedRef = useRef(false);
  const micGrantedRef = useRef(false);
  const liveEditedRef = useRef(false);
  const partialRef = useRef("");
  const micTestRef = useRef(false);
  const finishingRef = useRef(false);
  const voiceWarnedRef = useRef(false);
  const devicesRef = useRef<Array<{ id: string; label: string }>>([]);
  const peakRef = useRef(0);
  const levelListeners = useRef(new Set<(level: number) => void>());

  const ensureModules = useCallback(async (): Promise<Modules> => {
    if (modulesRef.current) return modulesRef.current;
    const [audio, vad, endpointing, bargein, policy] = await Promise.all([
      loadAudioModule(),
      loadVadModule(),
      loadEndpointingModule(),
      loadBargeInModule(),
      loadSttPolicyModule(),
    ]);
    modulesRef.current = { audio, vad, endpointing, bargein, policy };
    return modulesRef.current;
  }, []);

  /* ---------------------------------------------------------------- level */

  const emitLevel = useCallback((level: number) => {
    peakRef.current = Math.max(0, Number(level) || 0);
    levelListeners.current.forEach((listener) => listener(peakRef.current));
  }, []);

  const subscribeLevel = useCallback((listener: (level: number) => void) => {
    levelListeners.current.add(listener);
    listener(peakRef.current);
    return () => {
      levelListeners.current.delete(listener);
    };
  }, []);

  useEffect(() => {
    if (typeof requestIdleCallback === "function") {
      const id = requestIdleCallback(() => void ensureModules().catch(() => undefined));
      return () => cancelIdleCallback(id);
    }
    const timer = window.setTimeout(() => void ensureModules().catch(() => undefined), 2500);
    return () => window.clearTimeout(timer);
  }, [ensureModules]);

  /* -------------------------------------------------------------- helpers */

  const setStatus = useCallback((text: string) => {
    configRef.current.setStatus(text);
  }, []);

  const showMicNote = useCallback((text: string, tone: "info" | "error" = "info") => {
    setMicNote({ text, tone });
  }, []);

  const clearMicNote = useCallback(() => {
    setMicNote({ text: "", tone: "info" });
    setMicDetail("");
  }, []);

  const beginLiveTranscript = useCallback(() => {
    liveEditedRef.current = false;
    partialRef.current = "";
    setLiveText("");
    setLiveVisible(true);
  }, []);

  const endLiveTranscript = useCallback(() => {
    liveEditedRef.current = false;
    partialRef.current = "";
    setLiveVisible(false);
    setLiveText("");
  }, []);

  /** Interim text: the editable box follows it until the user types. */
  const updatePartial = useCallback((text: string) => {
    partialRef.current = String(text || "");
    if (!liveEditedRef.current) setLiveText(partialRef.current);
  }, []);

  const onLiveTextChange = useCallback((value: string) => {
    liveEditedRef.current = true;
    setLiveText(value);
  }, []);

  const liveValue = useCallback(() => {
    const value = liveEditedRef.current ? liveText.trim() : partialRef.current.trim();
    return value;
  }, [liveText]);

  const hasEndWord = useCallback(
    (text: string): boolean => {
      const modules = modulesRef.current;
      const lower = String(text || "").toLowerCase().trim();
      if (!lower || !modules) return false;
      return Object.values(modules.endpointing.END_WORDS).some((words) =>
        words.some((word) => lower === word || lower.endsWith(` ${word}`))
      );
    },
    []
  );

  const currentDevice = useCallback(() => deviceId, [deviceId]);

  const refreshDevices = useCallback(async () => {
    try {
      const { audio } = await ensureModules();
      const list = await audio.listMicrophones();
      devicesRef.current = list;
      setDevices(list);
    } catch {
      setDevices([]);
    }
  }, [ensureModules]);

  useEffect(() => {
    const timer = window.setTimeout(() => void refreshDevices(), 4000);
    return () => window.clearTimeout(timer);
  }, [refreshDevices]);

  const engineForAdapter = useCallback((adapter: string): EngineKind => {
    if (adapter === "wispr_api") return "wispr";
    if (adapter === "whisper_local") return "whisper";
    if (adapter === "xai_stt") return "xai";
    return "server";
  }, []);

  /* ------------------------------------------------------------------ TTS */

  const stopBargeMonitor = useCallback(() => {
    const monitor = monitorRef.current;
    monitorRef.current = null;
    if (!monitor) return;
    monitor.gate.disarm();
    monitor.onLevel = null;
    if (monitor.capture) void Promise.resolve(monitor.capture.cancel()).catch(() => undefined);
  }, []);

  const stopSpeaking = useCallback(() => {
    speakingRef.current = false;
    setSpeaking(false);
    const audio = speechRef.current;
    speechRef.current = null;
    if (audio) {
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch {
        /* already stopped */
      }
    }
    utteranceRef.current = null;
    if ("speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        /* nothing queued */
      }
    }
    stopBargeMonitor();
  }, [stopBargeMonitor]);

  const speakWithBrowser = useCallback(
    (text: string) => {
      if (!("speechSynthesis" in window)) {
        speakingRef.current = false;
        setSpeaking(false);
        return;
      }
      const { lang, slow, copy } = configRef.current;
      const voices = window.speechSynthesis.getVoices();
      const wanted = lang === "hi" ? "hi" : lang === "bn" ? "bn" : "en";
      const voice = voices.find((item) => item.lang.toLowerCase().startsWith(wanted));
      if (wanted !== "en" && !voice) {
        speakingRef.current = false;
        setSpeaking(false);
        if (!voiceWarnedRef.current) {
          setVoiceNote(copy.voice_missing ?? null);
          voiceWarnedRef.current = true;
        }
        return;
      }
      const utterance = new SpeechSynthesisUtterance(text);
      if (voice) utterance.voice = voice;
      utterance.rate = slow ? 0.72 : 1;
      utterance.onstart = () => {
        if (utteranceRef.current === utterance) void startBargeMonitor();
      };
      utterance.onend = () => {
        if (utteranceRef.current !== utterance) return;
        utteranceRef.current = null;
        speakingRef.current = false;
        setSpeaking(false);
        stopBargeMonitor();
      };
      utteranceRef.current = utterance;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    },
    [stopBargeMonitor]
  );

  const speak = useCallback(
    async (text: string) => {
      if (!text) return;
      stopSpeaking();
      speakingRef.current = true;
      setSpeaking(true);
      const { lang, ttsConfigured } = configRef.current;
      try {
        // Skip a provider the server reports as unconfigured, and stop retrying
        // one that already failed this session (a 503 per prompt is noise).
        const blob =
          ttsConfigured && !ttsFailedRef.current ? await synthesize(text, lang) : null;
        if (blob) {
          if (!speakingRef.current) return;
          const audio = new Audio(URL.createObjectURL(blob));
          speechRef.current = audio;
          audio.addEventListener("ended", () => {
            if (speechRef.current !== audio) return;
            speechRef.current = null;
            speakingRef.current = false;
            setSpeaking(false);
            stopBargeMonitor();
          });
          audio
            .play()
            .then(() => {
              if (speechRef.current === audio) void startBargeMonitor();
            })
            .catch(() => {
              if (speechRef.current === audio) {
                speakingRef.current = false;
                setSpeaking(false);
              }
            });
          return;
        }
      } catch {
        ttsFailedRef.current = true;
        /* fall through to the on-device voice */
      }
      if (!speakingRef.current) return;
      speakWithBrowser(text);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stopSpeaking, stopBargeMonitor, speakWithBrowser]
  );

  /* ------------------------------------------------------- barge-in + VAD */

  const answerVad = useCallback(async (): Promise<Vad> => {
    const modules = await ensureModules();
    const { VoiceActivityDetector, VAD_DEFAULTS } = modules.vad;
    const { fieldType, slow } = configRef.current;
    return new VoiceActivityDetector({
      threshold: VAD_DEFAULTS.threshold,
      silenceMs:
        VAD_DEFAULTS.silenceMs[fieldType as "short"] ?? VAD_DEFAULTS.silenceMs.short,
      minSpeechMs: 120,
      slow,
    });
  }, [ensureModules]);

  const answerWatcher = useCallback(
    (vad: Vad) => (level: number) => {
      emitLevel(level);
      const activity = vad.feed(level);
      const { copy } = configRef.current;
      if (activity.started) setStatus(copy.speaking ?? "");
      if (activity.ended) void finishCaptureRef.current?.("pause");
    },
    [emitLevel, setStatus]
  );

  const makeEndpoint = useCallback(async (): Promise<Endpoint> => {
    const modules = await ensureModules();
    const { slow } = configRef.current;
    const endpoint = new modules.endpointing.EndpointingEngine({
      slow,
      onEnd: ({ text, reason }: { text: string; reason: string }) => {
        endLiveTranscript();
        if (!text) return;
        configRef.current.setHeard(text);
        configRef.current.send(text, reason === "end_word" ? "end_word" : "typed");
      },
      onReask: ({ text }: { text: string }) => {
        if (text) configRef.current.setHeard(text);
      },
    });
    endpoint.begin({
      fieldType: configRef.current.fieldType || "short",
      language: configRef.current.lang,
    });
    return endpoint;
  }, [endLiveTranscript, ensureModules]);

  const adoptBargeMonitor = useCallback(
    (monitor: Monitor) => {
      if (monitorRef.current !== monitor) return;
      monitorRef.current = null;
      monitor.gate.disarm();
      captureRef.current = monitor.capture;
      const vadPromise = answerVad();
      void vadPromise.then((vad) => {
        vadRef.current = vad;
        monitor.onLevel = answerWatcher(vad);
      });
      endpointRef.current = null;
      beginLiveTranscript();
      setMicState("listening");
      setStatus(configRef.current.copy.interrupted ?? "");
      peakRef.current = 0;
      emitLevel(0);
      micGrantedRef.current = true;
    },
    [answerVad, answerWatcher, beginLiveTranscript, emitLevel, setStatus]
  );

  const bargeLevel = useCallback(
    (monitor: Monitor, level: number) => {
      if (monitorRef.current !== monitor) return;
      emitLevel(level);
      if (!monitor.gate.feed(level).interrupt) return;
      // Adopt first: stopSpeaking() disarms monitor state but must not close the
      // capture that is being kept as the answer channel.
      adoptBargeMonitor(monitor);
      stopSpeaking();
    },
    [adoptBargeMonitor, emitLevel, stopSpeaking]
  );

  const startBargeMonitor = useCallback(async () => {
    const { bargeIn, slow } = configRef.current;
    if (!bargeIn || !micGrantedRef.current || !speakingRef.current) return;
    if (monitorRef.current || captureRef.current || recognitionRef.current || micTestRef.current) {
      return;
    }
    const monitor: Monitor = {
      capture: null,
      gate: new (await ensureModules()).bargein.BargeInMonitor({ slow }),
      onLevel: null,
    };
    monitorRef.current = monitor;
    try {
      const { audio } = await ensureModules();
      monitor.capture = await audio.captureMicrophone({
        deviceId: currentDevice(),
        maxMs: HARD_MAX_MS,
        onLevel: (level: number) => {
          const current = monitorRef.current;
          if (current?.onLevel) current.onLevel(level);
          else if (current === monitor) bargeLevel(monitor, level);
        },
        onMaxStop: (blob: Blob) => {
          if (monitorRef.current === monitor) {
            stopBargeMonitor();
            return;
          }
          if (captureRef.current === monitor.capture) {
            captureRef.current = null;
            endLiveTranscript();
            void handleCapturedAudioRef.current?.(blob, "max");
          }
        },
      });
    } catch {
      if (monitorRef.current === monitor) monitorRef.current = null;
      return;
    }
    const alive = monitorRef.current === monitor && speakingRef.current;
    if (alive) {
      monitor.gate.arm();
    } else if (monitorRef.current === monitor) {
      stopBargeMonitor();
    } else if (monitor.capture) {
      void Promise.resolve(monitor.capture.cancel()).catch(() => undefined);
    }
  }, [
    bargeLevel,
    currentDevice,
    endLiveTranscript,
    ensureModules,
    stopBargeMonitor,
  ]);

  /* -------------------------------------------------------- browser speech */

  const stopRecognition = useCallback(() => {
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    endpointRef.current?.cancel();
    try {
      recognition?.abort();
    } catch {
      /* already stopped */
    }
    endLiveTranscript();
    setMicState("idle");
  }, [endLiveTranscript]);

  const micErrorMessage = useCallback((code: string) => {
    const { copy } = configRef.current;
    const map: Record<string, string | undefined> = {
      "permission-denied": copy.mic_permission,
      "no-device": copy.mic_no_device,
      "device-busy": copy.mic_busy,
      "device-unavailable": copy.mic_no_device,
      "insecure-context": copy.mic_insecure,
      "unsupported-context": copy.mic_unsupported,
    };
    return map[code] ?? copy.mic_error ?? "";
  }, []);

  const showMicError = useCallback(
    (code: string, detail?: string) => {
      const { copy } = configRef.current;
      setMicState("error");
      setStatus(copy.mic_error_short ?? "");
      showMicNote(micErrorMessage(code), "error");
      setMicDetail(detail ? `${detail}` : `microphone: ${code}`);
      emitLevel(0);
    },
    [emitLevel, micErrorMessage, setStatus, showMicNote]
  );

  const recognitionFailed = useCallback(
    (info: { code: string; key: string; detail: string }, recognition: Recognition) => {
      const { copy } = configRef.current;
      if (recognitionRef.current === recognition) recognitionRef.current = null;
      endpointRef.current?.cancel();
      endpointRef.current = null;
      try {
        recognition.abort();
      } catch {
        /* already stopped */
      }
      setMicState("idle");
      setEngine("typed");
      const message = copy[info.key] ?? micErrorMessage(info.code) ?? copy.stt_failed ?? "";
      setStatus(copy.mic_error_short ?? "");
      showMicNote(`${message} ${copy.type_instead ?? ""}`.trim(), "error");
      setMicDetail(info.detail);
      setLastSpeechError(info.detail);
    },
    [micErrorMessage, setStatus, showMicNote]
  );

  /** Close every microphone channel before the browser recogniser opens its own. */
  const releaseMicForRecognition = useCallback(async () => {
    stopBargeMonitor();
    const capture = captureRef.current;
    captureRef.current = null;
    endpointRef.current?.cancel();
    endpointRef.current = null;
    if (capture) {
      try {
        await capture.stop({ discard: true });
      } catch {
        /* already closed */
      }
    }
    emitLevel(0);
    // Give the device a beat to finish tearing down before a new session starts.
    await new Promise((resolve) => window.setTimeout(resolve, 120));
  }, [emitLevel, stopBargeMonitor]);

  const startWebSpeech = useCallback(
    async (reasonMessage: string) => {
      if (recognitionRef.current) return;
      if (captureRef.current || monitorRef.current) await releaseMicForRecognition();
      if (captureRef.current || monitorRef.current || recognitionRef.current) return;
      const { copy, lang, slow, fieldType } = configRef.current;
      const Recognition = recognitionCtor();
      if (!Recognition) {
        setEngine("typed");
        showMicNote(`${reasonMessage} ${copy.type_instead ?? ""}`.trim());
        return;
      }
      const recognition = new Recognition();
      recognitionRef.current = recognition;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.lang = LANGS[lang] ?? "en-IN";

      const modules = await ensureModules();
      const endpoint = new modules.endpointing.EndpointingEngine({
        slow,
        onEnd: ({ text, reason }: { text: string; reason: string }) => {
          if (recognitionRef.current === recognition) recognitionRef.current = null;
          try {
            recognition.stop();
          } catch {
            /* already stopped */
          }
          const finalText = liveValue() || text;
          endLiveTranscript();
          if (finalText) {
            configRef.current.setHeard(finalText);
            configRef.current.send(
              finalText,
              hasEndWord(finalText) ? "end_word" : reason === "end_word" ? "end_word" : "typed"
            );
          }
        },
        onReask: ({ text }: { text: string }) => {
          if (text) configRef.current.setHeard(text);
        },
      });
      endpoint.begin({ fieldType, language: lang });
      endpointRef.current = endpoint;

      recognition.onresult = (event) => {
        let transcript = "";
        for (let index = event.resultIndex; index < event.results.length; index += 1) {
          transcript += event.results[index][0].transcript;
        }
        transcript = transcript.trim();
        if (!transcript) return;
        configRef.current.setHeard(transcript);
        updatePartial(transcript);
        const last = event.results[event.results.length - 1];
        const confidence =
          last && last[0] && typeof last[0].confidence === "number" ? last[0].confidence : 0.9;
        endpoint.update(transcript, confidence);
      };
      recognition.onerror = (event) => {
        recognitionFailed(modules.policy.speechErrorInfo(event.error ?? "microphone-error"), recognition);
      };
      recognition.onend = () => {
        if (recognitionRef.current === recognition) recognitionRef.current = null;
        endpointRef.current?.cancel();
        endLiveTranscript();
        setMicState("idle");
      };

      micGrantedRef.current = true;
      beginLiveTranscript();
      setEngine("web");
      setMicState("listening");
      setStatus(copy.listening ?? "");
      showMicNote(copy.using_browser ?? "", "info");
      setMicDetail("SpeechRecognition: starting");
      try {
        recognition.start();
      } catch (error) {
        const name =
          error instanceof Error && error.name === "InvalidStateError"
            ? "invalid-state"
            : "microphone-error";
        recognitionFailed(modules.policy.speechErrorInfo(name), recognition);
      }
    },
    [
      beginLiveTranscript,
      endLiveTranscript,
      ensureModules,
      hasEndWord,
      liveValue,
      recognitionFailed,
      releaseMicForRecognition,
      setStatus,
      showMicNote,
      updatePartial,
    ]
  );

  /* -------------------------------------------------------- speech to text */

  const handleCapturedAudio = useCallback(
    async (blob: Blob, _reason: string) => {
      if (finishingRef.current) return;
      finishingRef.current = true;
      try {
        const { copy, health, lang } = configRef.current;
        const modules = await ensureModules();
        const encoded = await modules.audio.blobToBase64(blob);
        let result: SttResult = {
          text: "",
          detected_language: null,
          adapter: "none",
          error_code: "offline",
          errors: [],
          tried: [],
          attempts: [],
          latency_ms: null,
          total_latency_ms: 0,
        };
        try {
          result = await transcribe(encoded, lang);
        } catch {
          /* offline: keep the stable offline result shape */
        }
        setLastStt({
          adapter: result.adapter,
          error_code: result.error_code,
          errors: result.errors ?? [],
          tried: result.tried ?? [],
          textLength: String(result.text ?? "").length,
          at: new Date().toISOString(),
        });
        const text = String(result.text ?? "").trim();
        if (text) {
          setEngine(engineForAdapter(result.adapter));
          clearMicNote();
          configRef.current.setHeard(text);
          configRef.current.send(text, hasEndWord(text) ? "end_word" : "typed");
          return;
        }
        const noSpeech = modules.policy.whisperHeardNothing(result);
        const sttReason = (code: string | null) => {
          const map: Record<string, string | undefined> = {
            empty: copy.heard_nothing,
            missing_key: copy.stt_no_key,
            unauthorized: copy.stt_auth,
            timeout: copy.stt_timeout,
            unsupported_language: copy.stt_language,
            invalid_audio: copy.stt_audio,
            too_large: copy.stt_audio,
            offline: copy.stt_offline,
            client_side: copy.using_browser,
          };
          return map[code ?? "empty"] ?? copy.stt_failed ?? "";
        };
        const message = noSpeech
          ? copy.stt_retry ?? copy.heard_nothing ?? ""
          : sttReason(result.error_code);
        setStatus(message);
        setMicState("idle");
        // A local engine heard nothing: retry the same mic. Starting Web Speech
        // here would open a second microphone session and hide the real error.
        if (noSpeech || modules.policy.serverEngineReady(result, health)) {
          showMicNote(message, "error");
          return;
        }
        await startWebSpeech(message);
      } finally {
        finishingRef.current = false;
      }
    },
    [clearMicNote, engineForAdapter, ensureModules, hasEndWord, setStatus, showMicNote, startWebSpeech]
  );

  const handleCapturedAudioRef = useRef(handleCapturedAudio);
  handleCapturedAudioRef.current = handleCapturedAudio;

  /* --------------------------------------------------------------- capture */

  const finishCapture = useCallback(
    async (reason = "pause") => {
      const capture = captureRef.current;
      if (!capture) return;
      const { copy } = configRef.current;
      captureRef.current = null;
      stopBargeMonitor();
      endpointRef.current?.cancel();
      emitLevel(0);
      // An edited live transcript wins over the audio: the user corrected it.
      const edited = liveEditedRef.current ? liveValue() : "";
      endLiveTranscript();
      let blob: Blob | null = null;
      try {
        blob = await capture.stop({ discard: Boolean(edited) });
      } catch {
        blob = null;
      }
      if (edited) {
        configRef.current.setHeard(edited);
        configRef.current.send(edited, "typed");
        return;
      }
      if (!blob) {
        const message = copy.heard_nothing ?? "";
        setStatus(message);
        setMicState("idle");
        const modules = await ensureModules();
        if (modules.policy.engineReady(configRef.current.health)) {
          showMicNote(message, "error");
          return;
        }
        await startWebSpeech(message);
        return;
      }
      setMicState("thinking");
      setStatus(copy.processing ?? "");
      await handleCapturedAudio(blob, reason);
      setMicState("idle");
    },
    [
      emitLevel,
      endLiveTranscript,
      ensureModules,
      handleCapturedAudio,
      liveValue,
      setStatus,
      showMicNote,
      startWebSpeech,
      stopBargeMonitor,
    ]
  );

  const finishCaptureRef = useRef(finishCapture);
  finishCaptureRef.current = finishCapture;

  const startMicrophone = useCallback(async () => {
    const { active, copy, processing } = configRef.current;
    if (!active || processing || finishingRef.current || micTestRef.current) return;
    if (captureRef.current) {
      await finishCapture("tap");
      return;
    }
    if (recognitionRef.current) {
      stopRecognition();
      return;
    }
    // A tap during playback is a barge-in: keep the open mic, stop the voice.
    const monitor = monitorRef.current;
    if (monitor?.capture) {
      adoptBargeMonitor(monitor);
      stopSpeaking();
      setStatus(copy.listening ?? "");
      return;
    }
    stopSpeaking();
    const modules = await ensureModules();
    if (!modules.audio.microphoneAvailable()) {
      showMicError(window.isSecureContext ? "unsupported-context" : "insecure-context");
      return;
    }
    clearMicNote();
    endpointRef.current = await makeEndpoint();
    const vad = await answerVad();
    vadRef.current = vad;

    setMicState("listening");
    setStatus(copy.listening ?? "");
    peakRef.current = 0;
    emitLevel(0);
    beginLiveTranscript();
    try {
      captureRef.current = await modules.audio.captureMicrophone({
        deviceId: currentDevice(),
        maxMs: HARD_MAX_MS,
        onLevel: answerWatcher(vad),
        onMaxStop: (blob: Blob) => {
          captureRef.current = null;
          endLiveTranscript();
          void handleCapturedAudio(blob, "max");
        },
      });
      micGrantedRef.current = true;
      void refreshDevices();
    } catch (error) {
      captureRef.current = null;
      endLiveTranscript();
      const code =
        error && typeof error === "object" && "code" in error
          ? String((error as { code: unknown }).code)
          : "microphone-error";
      showMicError(code);
    }
  }, [
    adoptBargeMonitor,
    answerVad,
    answerWatcher,
    beginLiveTranscript,
    clearMicNote,
    currentDevice,
    emitLevel,
    endLiveTranscript,
    ensureModules,
    finishCapture,
    handleCapturedAudio,
    makeEndpoint,
    refreshDevices,
    setStatus,
    showMicError,
    stopRecognition,
    stopSpeaking,
  ]);

  const submitLive = useCallback(() => {
    const value = liveValue();
    if (!value) return;
    if (recognitionRef.current) stopRecognition();
    const capture = captureRef.current;
    captureRef.current = null;
    endpointRef.current?.cancel();
    stopBargeMonitor();
    if (capture) void Promise.resolve(capture.cancel()).catch(() => undefined);
    endLiveTranscript();
    emitLevel(0);
    setMicState("idle");
    configRef.current.setHeard(value);
    configRef.current.send(value, "typed");
  }, [emitLevel, endLiveTranscript, liveValue, stopBargeMonitor, stopRecognition]);

  const runMicTest = useCallback(async () => {
    if (micTestRef.current) return;
    const { copy } = configRef.current;
    if (captureRef.current) await finishCapture("tap");
    if (recognitionRef.current) stopRecognition();
    const modules = await ensureModules();
    if (!modules.audio.microphoneAvailable()) {
      showMicError(window.isSecureContext ? "unsupported-context" : "insecure-context");
      return;
    }
    micTestRef.current = true;
    setMicTestNote(copy.mic_testing ?? "");
    let capture: CaptureController | null = null;
    let peak = 0;
    try {
      capture = await modules.audio.captureMicrophone({
        deviceId,
        maxMs: 5000,
        onLevel: (level: number) => {
          peak = Math.max(peak, level);
          emitLevel(level);
        },
      });
      void refreshDevices();
      await new Promise((resolve) => window.setTimeout(resolve, 3000));
      if (peak < 0.01) {
        setMicTestNote(copy.mic_no_sound ?? "");
        setMicState("error");
      } else {
        setMicTestNote(copy.mic_ok ?? "");
        setMicState("idle");
      }
    } catch (error) {
      setMicTestNote(null);
      const code =
        error && typeof error === "object" && "code" in error
          ? String((error as { code: unknown }).code)
          : "microphone-error";
      showMicError(code);
    } finally {
      if (capture) await capture.stop({ discard: true });
      emitLevel(0);
      micTestRef.current = false;
    }
  }, [deviceId, emitLevel, ensureModules, finishCapture, refreshDevices, showMicError, stopRecognition]);

  /** Full teardown used by "Forget everything" and unmount. */
  const stopAll = useCallback(() => {
    stopSpeaking();
    const capture = captureRef.current;
    captureRef.current = null;
    endpointRef.current?.cancel();
    endpointRef.current = null;
    stopRecognition();
    if (capture) void Promise.resolve(capture.cancel()).catch(() => undefined);
    endLiveTranscript();
    emitLevel(0);
    setMicState("idle");
  }, [emitLevel, endLiveTranscript, stopRecognition, stopSpeaking]);

  useEffect(
    () => () => {
      // Never leave a track or an animation running after the app goes away.
      stopAll();
    },
    [stopAll]
  );

  const setEngineFromHealth = useCallback(
    (names: string[]) => {
      if (names.includes("wispr_api")) setEngine("wispr");
      else if (names.includes("whisper_local")) setEngine("whisper");
      else if (names.includes("xai_stt")) setEngine("xai");
      else setEngine("demo");
    },
    []
  );

  const diagnostics = useCallback(() => {
    const { copy, health } = configRef.current;
    const engines = Object.entries(health?.stt ?? {})
      .filter(([name]) => name !== "web_speech" && name !== "text")
      .map(([name, value]) => `${name}=${value === true ? "configured" : value}`);
    const selected = devicesRef.current.find((item) => item.id === deviceId);
    const errorLine =
      lastStt && lastStt.errors.length
        ? lastStt.errors.map((item) => `${item.adapter}:${item.error}`).join(", ")
        : "none";
    const sttLine = lastStt
      ? `${lastStt.adapter} code=${lastStt.error_code ?? "ok"} len=${lastStt.textLength} errors=[${errorLine}] tried=${lastStt.tried.join(">")}`
      : copy.diag_none ?? "";
    return [
      [copy.diag_browser ?? "Browser", browserName()],
      [copy.diag_secure ?? "Secure context", window.isSecureContext ? "yes" : "no"],
      [copy.diag_device ?? "Input device", selected ? selected.label : deviceId],
      [copy.diag_peak ?? "Peak level", `${Math.round(peakRef.current * 320)}%`],
      [copy.diag_health ?? "Server engines", engines.length ? engines.join(" · ") : "none"],
      [copy.diag_stt ?? "Last STT", sttLine],
      ["SpeechRecognition", lastSpeechError ?? "none"],
    ] as Array<[string, string]>;
  }, [deviceId, lastSpeechError, lastStt]);

  return {
    micState,
    engine,
    speaking,
    liveVisible,
    liveText,
    micNote,
    micDetail,
    micTestNote,
    voiceNote,
    devices,
    deviceId,
    setDevice: setDeviceId,
    lastStt,
    startMicrophone,
    runMicTest,
    submitLive,
    setLiveText: onLiveTextChange,
    speak,
    stopSpeaking,
    stopAll,
    stopRecognition,
    subscribeLevel,
    peak: () => peakRef.current,
    refreshDevices,
    diagnostics,
    setEngineFromHealth,
    showMicError,
    clearMicNote,
  };
}

function browserName(): string {
  const data = (navigator as unknown as { userAgentData?: { brands?: Array<{ brand: string; version: string }> } })
    .userAgentData;
  if (data?.brands?.length) {
    return data.brands.map((brand) => `${brand.brand} ${brand.version}`).join(", ");
  }
  const match = String(navigator.userAgent).match(/(Edg|OPR|Chrome|Firefox|Safari)\/([\d.]+)/);
  return match ? `${match[1]} ${match[2]}` : String(navigator.userAgent).slice(0, 80);
}

export type VoiceEngine = ReturnType<typeof useVoiceEngine>;
