import { useCallback, useEffect, useRef, useState } from "react";

export type MicTestStatus = "off" | "starting" | "listening" | "heard" | "blocked" | "missing";

const CHIME_NOTES = [523.25, 659.25, 783.99]; // C, E, G
const NOTE_GAP = 0.22;
const CHIME_MS = 1200;
const HEARD_LEVEL = 0.15;

function playChime(ctx: AudioContext) {
  CHIME_NOTES.forEach((frequency, i) => {
    const start = ctx.currentTime + 0.05 + i * NOTE_GAP;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(0.25, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.6);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + 0.65);
  });
}

/**
 * Speaker and microphone check. The speaker test plays a short chime. The
 * microphone test measures how loud the input is; nothing is recorded.
 */
export function useAudioTest(micOn: boolean) {
  const [testing, setTesting] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [micStatus, setMicStatus] = useState<MicTestStatus>("off");
  const [level, setLevel] = useState(0);
  const ctxRef = useRef<AudioContext | null>(null);
  const chimeEndsAt = useRef(0);
  const chimeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const playSound = useCallback(() => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    void ctx.resume();
    playChime(ctx);
    chimeEndsAt.current = performance.now() + CHIME_MS;
    setPlaying(true);
    clearTimeout(chimeTimer.current);
    chimeTimer.current = setTimeout(() => setPlaying(false), CHIME_MS);
  }, []);

  const start = useCallback(() => {
    // Browsers only allow sound that starts from a click, so this runs in the click handler
    ctxRef.current ??= new AudioContext();
    setTesting(true);
    playSound();
  }, [playSound]);

  const stop = useCallback(() => {
    clearTimeout(chimeTimer.current);
    void ctxRef.current?.close();
    ctxRef.current = null;
    setPlaying(false);
    setTesting(false);
  }, []);

  useEffect(
    () => () => {
      clearTimeout(chimeTimer.current);
      void ctxRef.current?.close();
      ctxRef.current = null;
    },
    [],
  );

  // Listen to the microphone while the test is open and the mic is switched on
  useEffect(() => {
    const ctx = ctxRef.current;
    if (!testing || !micOn || !ctx) {
      setMicStatus("off");
      setLevel(0);
      return;
    }
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    let stream: MediaStream | undefined;
    setMicStatus("starting");

    const listen = async () => {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      ctx.createMediaStreamSource(stream).connect(analyser); // not connected to the speakers, so no echo
      const samples = new Float32Array(analyser.fftSize);
      setMicStatus("listening");
      timer = setInterval(() => {
        analyser.getFloatTimeDomainData(samples);
        const loudness = Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length);
        const next = Math.min(1, loudness * 6);
        setLevel(next);
        // Ignore the chime itself, which the microphone can pick up
        if (next > HEARD_LEVEL && performance.now() > chimeEndsAt.current + 300) setMicStatus("heard");
      }, 80);
    };

    listen().catch((error: unknown) => {
      if (cancelled) return;
      stream?.getTracks().forEach((t) => t.stop());
      const name = error instanceof Error ? error.name : "";
      setMicStatus(name === "NotAllowedError" ? "blocked" : "missing");
    });

    return () => {
      cancelled = true;
      clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [testing, micOn]);

  return { testing, playing, micStatus, level, start, stop, playSound };
}
