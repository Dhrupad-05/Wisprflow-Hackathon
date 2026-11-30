import type { SttResult } from "../types/api";
import { apiPost, apiPostBlob } from "./apiClient";

/** Server speech routes. Audio is sent in memory and never persisted. */

export function transcribe(audioBase64: string, language: string): Promise<SttResult> {
  return apiPost<SttResult>(
    "/v1/stt",
    {
      audio: audioBase64,
      language,
      dictionary_context: ["SBI", "Kisan Credit Card", "Udyam", "PM-KISAN"],
    },
    60000
  );
}

export function synthesize(text: string, language: string): Promise<Blob | null> {
  return apiPostBlob("/v1/tts", { text, language }, 15000);
}
