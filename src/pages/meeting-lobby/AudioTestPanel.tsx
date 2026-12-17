import type { MicTestStatus } from "@/hooks/useAudioTest";

const MIC_MESSAGE: Record<MicTestStatus, string> = {
  off: "Your mic is off. Turn it on to test it.",
  starting: "Starting your microphone…",
  listening: "Say something to test your microphone.",
  heard: "Your microphone is working.",
  blocked: "Microphone access is blocked. Allow it in your browser settings, then test again.",
  missing: "Couldn't open a microphone. Check that one is connected, then test again.",
};

interface AudioTestPanelProps {
  playing: boolean;
  micStatus: MicTestStatus;
  level: number;
  onPlay: () => void;
}

export default function AudioTestPanel({ playing, micStatus, level, onPlay }: AudioTestPanelProps) {
  const failed = micStatus === "blocked" || micStatus === "missing";
  const messageColor = failed ? "var(--danger)" : micStatus === "heard" ? "var(--success)" : "var(--text-muted)";

  return (
    <div className="mt-4 pt-4 border-t flex flex-col gap-3" style={{ borderColor: "var(--border)" }}>
      <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
        Audio Test
      </p>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 flex items-center justify-center rounded-lg flex-shrink-0" style={{ backgroundColor: "var(--accent-light)" }}>
            <i className="ri-volume-up-line text-xs" style={{ color: "var(--accent-text)" }} />
          </div>
          <div className="flex flex-col">
            <span className="text-sm" style={{ color: "var(--text-secondary)" }}>Speaker</span>
            <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
              {playing ? "Playing a test sound…" : "Didn't hear it? Turn up your volume and play it again."}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onPlay}
          disabled={playing}
          className="px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-default"
          style={{ borderColor: "var(--border)", color: "var(--text-secondary)", backgroundColor: "var(--bg-elevated)" }}
        >
          Play again
        </button>
      </div>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 flex items-center justify-center rounded-lg flex-shrink-0" style={{ backgroundColor: "var(--accent-light)" }}>
            <i className="ri-mic-line text-xs" style={{ color: "var(--accent-text)" }} />
          </div>
          <div className="flex flex-col">
            <span className="text-sm" style={{ color: "var(--text-secondary)" }}>Microphone</span>
            <span role="status" className="text-[11px]" style={{ color: messageColor }}>{MIC_MESSAGE[micStatus]}</span>
          </div>
        </div>
        {(micStatus === "listening" || micStatus === "heard") && (
          <div
            role="meter"
            aria-label="Microphone level"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(level * 100)}
            className="w-24 h-2 rounded-full overflow-hidden flex-shrink-0"
            style={{ backgroundColor: "var(--border)" }}
          >
            <div
              className="h-full rounded-full transition-[width] duration-75"
              style={{ width: `${Math.round(level * 100)}%`, backgroundColor: "var(--success)" }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
