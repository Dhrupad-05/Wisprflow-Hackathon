/**
 * Interfaces for the runtime ES modules the unchanged FastAPI app serves.
 *
 * The modules are loaded from their real HTTP paths (`/audio.js`,
 * `/packages/voice/*.js`, `/stt-policy.js`, `/site-open.js`) and never bundled:
 * one copy of the audio-worklet, VAD, endpointing and fallback-policy logic
 * exists, and the existing Node/browser tests keep exercising those files.
 */

export interface MicrophoneCapture {
  mode: string;
  sampleRate: number;
  deviceLabel: string;
  peak(): number;
  stop(options?: { discard?: boolean }): Promise<Blob | null>;
  cancel(): Promise<void>;
}

export interface AudioModule {
  captureMicrophone(options?: {
    deviceId?: string;
    maxMs?: number;
    onLevel?: (level: number, peak: number) => void;
    onMaxStop?: (blob: Blob) => void;
  }): Promise<MicrophoneCapture>;
  listMicrophones(): Promise<Array<{ id: string; label: string }>>;
  microphoneAvailable(): boolean;
  blobToBase64(blob: Blob): Promise<string>;
}

export interface VadModule {
  VoiceActivityDetector: new (options?: {
    threshold?: number;
    startBlocks?: number;
    minSpeechMs?: number;
    silenceMs?: number;
    slow?: boolean;
    clock?: () => number;
  }) => {
    feed(level: number, at?: number): {
      voiced: boolean;
      started: boolean;
      ended: boolean;
      spoke: boolean;
      peak: number;
      speechMs: number;
      threshold: number;
    };
    reset(): void;
  };
  VAD_DEFAULTS: {
    threshold: number;
    silenceMs: Record<"short" | "amount" | "name" | "digits", number>;
  };
}

export interface EndpointingModule {
  EndpointingEngine: new (options?: {
    slow?: boolean;
    onEnd?: (payload: { text: string; reason: string; elapsed: number }) => void;
    onReask?: (payload: { reason?: string; text: string }) => void;
  }) => {
    begin(options?: { fieldType?: string; language?: string }): void;
    partial(text: string): { text: string };
    update(text: string, confidence?: number): void;
    extend(ms?: number): number | undefined;
    finish(reason?: string): void;
    cancel(): void;
  };
  END_WORDS: Record<string, string[]>;
}

export interface BargeInModule {
  BargeInMonitor: new (options?: { slow?: boolean; clock?: () => number }) => {
    arm(): number;
    disarm(): void;
    feed(level: number, at?: number): { interrupt: boolean; gate: string };
  };
}

export interface SttPolicyModule {
  engineReady(health: unknown): boolean;
  readyEngineNames(health: unknown): string[];
  whisperHeardNothing(result: unknown): boolean;
  serverEngineReady(result: unknown, health: unknown): boolean;
  speechErrorInfo(name: string): { code: string; key: string; detail: string };
}

export interface SiteOpenModule {
  absoluteSiteUrl(url: string, origin: string): string;
  needsOpenSiteFallback(ack: { ok: boolean } | null, popup: Window | null): boolean;
}
