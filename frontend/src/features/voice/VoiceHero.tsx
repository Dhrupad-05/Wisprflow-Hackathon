import { useAssistant } from "../assistant/AssistantProvider";
import { Button } from "../../components/ui/Button";
import { StatusMessage } from "../../components/feedback/StatusMessage";
import { AudioMeter } from "./AudioMeter";
import { EngineBadge } from "./EngineBadge";
import { MicBanner } from "./MicBanner";
import { MicButton } from "./MicButton";

export function VoiceHero() {
  const { state, copy, voice } = useAssistant();

  return (
    <div className="voice">
      <MicButton />
      <AudioMeter />
      <StatusMessage status={state.status} error={state.turnError} />

      <p className="mic-detail" id="mic-detail" hidden={!voice.micDetail}>
        {voice.micDetail}
      </p>

      <div className="mic-tools">
        <EngineBadge />
        <label className="sr-only" htmlFor="mic-device">
          {copy.mic_device_label}
        </label>
        <select
          id="mic-device"
          className="device-select"
          aria-label={copy.mic_device_label}
          value={voice.deviceId}
          onChange={(event) => voice.setDevice(event.target.value)}
          hidden={voice.devices.length === 0}
        >
          <option value="default">Default microphone</option>
          {voice.devices.map((device) => (
            <option key={device.id || device.label} value={device.id || "default"}>
              {device.label}
            </option>
          ))}
        </select>
        <Button id="mic-test" small onClick={() => void voice.runMicTest()}>
          {copy.mic_test}
        </Button>
      </div>

      <p className="mic-note" id="mic-test-state" hidden={!voice.micTestNote}>
        {voice.micTestNote}
      </p>

      <MicBanner />
    </div>
  );
}
