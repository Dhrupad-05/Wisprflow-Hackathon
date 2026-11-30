import { useAssistant } from "../../features/assistant/AssistantProvider";

const ENGINE_COPY: Record<string, string> = {
  wispr_api: "engine_wispr",
  whisper_local: "engine_whisper",
  xai_stt: "engine_xai",
};

/**
 * Truthful engine state: a configured key is not a ready engine, so only
 * `stt_ready` (a recorded success) is reported as ready.
 */
export function HealthChip() {
  const { health, healthError, copy } = useAssistant();

  if (healthError) {
    return (
      <span className="health-chip" id="health-chip" data-mode="demo">
        {copy.offline_status}
      </span>
    );
  }

  if (!health) {
    return (
      <span className="health-chip" id="health-chip" data-mode="loading" aria-busy="true">
        {copy.voice_loading}
      </span>
    );
  }

  const engines = (health.stt_ready ?? []).map((name) => copy[ENGINE_COPY[name] ?? ""] ?? name);
  const loading = health.voice_loading;
  const mode = engines.length || loading ? "voice" : "demo";
  const text = engines.length
    ? `${copy.voice_ready}: ${engines.join(", ")}`
    : loading
      ? copy.voice_loading
      : copy.demo_hint;

  return (
    <span className="health-chip" id="health-chip" data-mode={mode}>
      {text}
    </span>
  );
}
