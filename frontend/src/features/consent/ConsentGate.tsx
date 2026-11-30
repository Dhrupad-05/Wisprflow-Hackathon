import { useAssistant } from "../assistant/AssistantProvider";
import { LANGUAGES, type LanguageCode } from "../../hooks/useLocalization";
import { Button } from "../../components/ui/Button";
import { Select } from "../../components/ui/Select";
import { ErrorState } from "../../components/feedback/ErrorState";

/**
 * Consent gate: the language choice and the privacy explanation come before
 * any session exists, so no transcript can be produced before consent.
 */
export function ConsentGate() {
  const { copy, lang, state, actions } = useAssistant();

  return (
    <div className="consent" id="consent-gate" tabIndex={-1}>
      <div className="consent__shell">
        <aside className="consent__aside">
          <span className="brand-mark brand-mark--inverse" aria-hidden="true">
            {copy.brand_mark}
          </span>
          <h2 className="consent__heading">{copy.consent_title}</h2>
          <p className="consent__tagline" id="consent-tagline">
            {copy.tagline}
          </p>
          <ul className="consent__points">
            {[1, 2, 3].map((index) => (
              <li key={index}>
                <span className="consent__point-index" aria-hidden="true">
                  0{index}
                </span>
                <span id={`consent-point-${index}`}>{copy[`consent_point_${index}`]}</span>
              </li>
            ))}
          </ul>
        </aside>

        <section
          className="consent__card"
          role="dialog"
          aria-modal="true"
          aria-labelledby="consent-title"
          aria-busy={state.starting}
        >
          <p className="eyebrow">BOLO SAHAYAK</p>
          <h1 className="consent__title" id="consent-title">
            Bolo Sahayak
          </h1>
          <p className="consent__text" id="consent-text">
            {copy.consent}
          </p>

          <details className="consent__more">
            <summary>{copy.consent_detail_title}</summary>
            <p>{copy.consent_detail}</p>
          </details>

          <Select
            id="consent-lang"
            label={copy.language}
            value={lang}
            onChange={(event) => actions.switchLanguage(event.target.value as LanguageCode)}
            options={LANGUAGES.map((item) => ({ value: item.code, label: item.label }))}
          />

          <Button
            id="consent-yes"
            variant="primary"
            block
            onClick={() => void actions.start()}
            disabled={state.starting}
          >
            {state.starting ? copy.processing : copy.agree}
          </Button>

          {state.startError ? (
            <ErrorState
              message={copy.network_error}
              actionLabel={copy.retry_action}
              onRetry={() => void actions.start()}
            />
          ) : null}

          <p className="consent__note">{copy.consent_note}</p>
        </section>
      </div>
    </div>
  );
}
