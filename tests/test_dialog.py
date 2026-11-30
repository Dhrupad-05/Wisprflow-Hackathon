from services.api.dialog import handle


def test_deposit_confirmation_gate_and_reroute():
    s = {"state": "IDLE", "entities": {}, "log": []}
    handle(s, "Ami chashi amar loan lagbe")
    assert s["service"] == "kcc_loan"
    handle(s, "Na, taka jama dite chai")
    assert s["service"] == "deposit"
    handle(s, "SBI")
    # Account number: typed by the user, never captured from speech.
    handle(s, "ho gaya")
    handle(s, "paanch hazaar")
    assert s["state"] == "CONFIRMING_FIELD"
    handle(s, "haan")
    handle(s, "no")
    handle(s, "ho gaya")
    assert s["state"] == "CONFIRMING"
    assert handle(s, "pause")["state"] == "CONFIRMING"
    assert handle(s, "haan")["state"] == "SUBMITTED"


def test_wipe():
    s = {"state": "FORM_FILLING", "log": [{"heard": "x"}]}
    out = handle(s, "forget everything")
    assert out["state"] == "IDLE" and s["log"] == []
