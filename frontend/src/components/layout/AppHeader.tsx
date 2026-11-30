import { useAssistant } from "../../features/assistant/AssistantProvider";
import { LANGUAGES, type LanguageCode } from "../../hooks/useLocalization";
import { Select } from "../ui/Select";
import { HealthChip } from "./HealthChip";

export function AppHeader() {
  const { state, copy, lang, actions } = useAssistant();

  return (
    <header className="site-header">
      <div className="site-header__brand">
        <span className="brand-mark" aria-hidden="true">
          {copy.brand_mark}
        </span>
        <div className="site-header__copy">
          <p className="eyebrow">BOLO SAHAYAK</p>
          <h1 className="site-title">Bolo Sahayak</h1>
          <p className="tagline" id="tagline">
            {copy.tagline}
          </p>
        </div>
      </div>
      {state.phase === "session" ? (
        <div className="site-header__actions">
          <HealthChip />
          <Select
            id="lang"
            label={copy.language}
            hideLabel
            value={lang}
            onChange={(event) => actions.switchLanguage(event.target.value as LanguageCode)}
            options={LANGUAGES.map((item) => ({ value: item.code, label: item.label }))}
          />
        </div>
      ) : null}
    </header>
  );
}
