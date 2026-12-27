import { useEffect, useRef, useState } from "react";
import { Bell, Mic, Square } from "lucide-react";
import { api, base } from "./live.js";
interface Recognition {
  lang: string;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: (event: {
    results: ArrayLike<ArrayLike<{ transcript: string }>>;
  }) => void;
  onerror: (event: { error: string }) => void;
  onend: () => void;
}
declare global {
  interface Window {
    SpeechRecognition?: new () => Recognition;
    webkitSpeechRecognition?: new () => Recognition;
  }
}
export function Voice({ write }: { write: (s: string) => void }) {
  const Speech = window.SpeechRecognition ?? window.webkitSpeechRecognition;
  const ref = useRef<Recognition | null>(null);
  const [live, setLive] = useState(false),
    [error, setError] = useState("");
  useEffect(
    () => () => {
      ref.current?.abort();
    },
    [],
  );
  if (!Speech)
    return (
      <small>
        Voice input unavailable in this browser. Type your question below.
      </small>
    );
  function toggle() {
    if (!Speech) return;
    if (live) {
      ref.current?.stop();
      return;
    }
    setError("");
    try {
      const r = new Speech();
      ref.current = r;
      r.lang = "en-IN";
      r.onresult = (e) => {
        const transcript = e.results[0]?.[0]?.transcript?.trim();
        if (transcript) write(transcript.slice(0, 250));
        else setError("No speech detected. Try again or type your question.");
      };
      r.onerror = (e) => {
        setLive(false);
        setError(
          e.error === "not-allowed" || e.error === "service-not-allowed"
            ? "Microphone permission denied."
            : "Voice unavailable. Type your question instead.",
        );
      };
      r.onend = () => {
        if (ref.current === r) setLive(false);
      };
      setLive(true);
      r.start();
    } catch {
      setLive(false);
      setError("Voice input could not start.");
    }
  }
  return (
    <>
      <button onClick={toggle}>
        {live ? <Square /> : <Mic />}
        {live ? "Stop listening" : "Voice input"}
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
export function Alerts({ keyString }: { keyString: string }) {
  const [on, setOn] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const supported =
    !!keyString &&
    "Notification" in window &&
    "PushManager" in window &&
    "serviceWorker" in navigator;
  useEffect(() => {
    if (supported)
      navigator.serviceWorker.ready
        .then((r) => r.pushManager.getSubscription())
        .then((s) => setOn(!!s))
        .catch(() => setError("Unable to check notification status."));
  }, [supported]);
  async function toggle() {
    setBusy(true);
    setError("");
    try {
      if (!on && (await Notification.requestPermission()) !== "granted")
        throw Error(
          "Allow notifications in your browser settings to subscribe.",
        );
      const r = await navigator.serviceWorker.ready;
      if (on) {
        const sub = await r.pushManager.getSubscription();
        if (sub) {
          await api(base + "/push", { endpoint: sub.endpoint }, "DELETE");
          await sub.unsubscribe();
        }
        setOn(false);
      } else {
        const sub = await r.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: keyString,
        });
        try {
          await api(base + "/push", sub.toJSON());
          setOn(true);
        } catch (e) {
          await sub.unsubscribe();
          throw e;
        }
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="alerts">
      {supported ? (
        <button onClick={toggle} disabled={busy}>
          <Bell />
          {on ? "Turn off wicket alerts" : "Enable wicket alerts"}
        </button>
      ) : (
        <small>Wicket alerts unavailable on this server or browser.</small>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
