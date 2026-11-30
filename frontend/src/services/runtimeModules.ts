import type {
  AudioModule,
  BargeInModule,
  EndpointingModule,
  SiteOpenModule,
  SttPolicyModule,
  VadModule,
} from "../types/runtime";

/**
 * Lazy loaders for the modules served by the FastAPI app.
 *
 * The specifier is a variable on purpose: it keeps Rollup from trying to
 * resolve or bundle a file that only exists on the server, and it keeps the
 * built `app.js` free of extra chunks on unserved paths.
 */

const AUDIO_URL = "/audio.js";
const VAD_URL = "/packages/voice/vad.js";
const ENDPOINTING_URL = "/packages/voice/endpointing.js";
const BARGEIN_URL = "/packages/voice/bargein.js";
const STT_POLICY_URL = "/stt-policy.js";
const SITE_OPEN_URL = "/site-open.js";

const cache = new Map<string, Promise<unknown>>();

function once<T>(key: string, url: string): Promise<T> {
  const existing = cache.get(key) as Promise<T> | undefined;
  if (existing) return existing;
  const pending = import(/* @vite-ignore */ url).catch((error: unknown) => {
    cache.delete(key);
    throw error;
  }) as Promise<T>;
  cache.set(key, pending);
  return pending;
}

export const loadAudioModule = (): Promise<AudioModule> => once("audio", AUDIO_URL);

export const loadVadModule = (): Promise<VadModule> => once("vad", VAD_URL);

export const loadEndpointingModule = (): Promise<EndpointingModule> =>
  once("endpointing", ENDPOINTING_URL);

export const loadBargeInModule = (): Promise<BargeInModule> => once("bargein", BARGEIN_URL);

export const loadSttPolicyModule = (): Promise<SttPolicyModule> =>
  once("stt-policy", STT_POLICY_URL);

export const loadSiteOpenModule = (): Promise<SiteOpenModule> => once("site-open", SITE_OPEN_URL);
