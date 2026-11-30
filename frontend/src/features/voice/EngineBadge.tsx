import { useAssistant } from "../assistant/AssistantProvider";

const LABEL_KEYS: Record<string, string> = {
  wispr: "engine_wispr",
  whisper: "engine_whisper",
  xai: "engine_xai",
  server: "engine_xai",
  web: "engine_web",
  text: "engine_text",
  demo: "engine_demo",
};

/**
 * Engine names stay in English on purpose: they are product/brand terms, and a
 * stable label is what the diagnostics and the existing browser flows match on.
 * The localized wording is kept as the accessible description.
 */
const ENGINE_NAMES: Record<string, string> = {
  wispr: "Wispr",
  whisper: "Local voice",
  xai: "Server voice",
  server: "Server voice",
  web: "Web Speech",
  text: "Typed",
  demo: "Demo",
};

export function EngineBadge() {
  const { copy, voice } = useAssistant();
  const localized = copy[LABEL_KEYS[voice.engine] ?? "engine_demo"];

  return (
    <span
      className="engine"
      id="engine-badge"
      data-engine={voice.engine}
      title={localized}
      aria-label={localized}
    >
      {ENGINE_NAMES[voice.engine] ?? "Demo"}
    </span>
  );
}
