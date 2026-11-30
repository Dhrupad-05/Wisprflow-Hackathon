import { useAssistant } from "../assistant/AssistantProvider";

export function PrivacyNotice() {
  const { state, copy, actions } = useAssistant();

  return (
    <section className="notice" aria-label="Privacy notice">
      <button
        id="notice-toggle"
        type="button"
        className="notice__toggle"
        aria-expanded={state.noticeOpen}
        aria-controls="notice"
        onClick={actions.toggleNotice}
      >
        {copy.notice_toggle}
      </button>
      <p className="notice__text" id="notice" hidden={!state.noticeOpen}>
        {copy.consent}
      </p>
    </section>
  );
}
