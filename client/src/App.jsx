import { useEffect, useMemo, useState } from "react";
import "./App.css";

const STYLES = [
  { id: "", label: "স্বাভাবিক" },
  { id: "cheerful and friendly", label: "আনন্দিত" },
  { id: "calm and gentle", label: "শান্ত" },
  { id: "clear news reading, steady pace", label: "খবরের মতো" },
  { id: "warm storytelling, expressive", label: "গল্পের মতো" },
];

const FILTERS = [
  { id: "all", label: "সব ভয়েস" },
  { id: "female", label: "মহিলা" },
  { id: "male", label: "পুরুষ" },
];

const SAMPLE =
  "আজকের আকাশটা খুব পরিষ্কার। বিকেলের রোদ গাছের পাতায় পড়ে সোনালি হয়ে গেছে।";

export default function App() {
  const [voices, setVoices] = useState([]);
  const [text, setText] = useState(SAMPLE);
  const [voice, setVoice] = useState("Kore");
  const [style, setStyle] = useState("");
  const [filter, setFilter] = useState("all");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [audioUrl, setAudioUrl] = useState("");
  const [fileName, setFileName] = useState("bangla-voice.mp3");

  useEffect(() => {
    let ignore = false;
    fetch("/api/voices")
      .then((res) => res.json())
      .then((data) => {
        if (!ignore && Array.isArray(data.voices)) setVoices(data.voices);
      })
      .catch(() => {
        if (!ignore) setError("সার্ভার চালু আছে কিনা দেখে নিন।");
      });
    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const visibleVoices = useMemo(() => {
    if (filter === "all") return voices;
    return voices.filter((item) => item.gender === filter);
  }, [filter, voices]);

  async function speak(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, voice, style }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "অডিও বানানো যায়নি।");
      }

      const blob = await res.blob();
      const nextUrl = URL.createObjectURL(blob);
      setAudioUrl((current) => {
        if (current) URL.revokeObjectURL(current);
        return nextUrl;
      });
      setFileName(`bangla-${voice.toLowerCase()}.mp3`);
    } catch (err) {
      setError(err.message || "অডিও বানানো যায়নি।");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page">
      <header className="hero">
        <p className="mark">স্বর</p>
        <h1>বাংলা লেখা, আলাদা আলাদা কণ্ঠে।</h1>
        <p className="lede">
          টেক্সট লিখুন, একটা ভয়েস বেছে নিন, শুনুন, তারপর MP3 ফাইল ডাউনলোড করুন।
          চাবি শুধু সার্ভারে থাকে।
        </p>
      </header>

      <form className="studio" onSubmit={speak}>
        <section className="composer">
          <label htmlFor="script">বাংলা টেক্সট</label>
          <textarea
            id="script"
            value={text}
            maxLength={4000}
            onChange={(event) => setText(event.target.value)}
            placeholder="এখানে বাংলায় লিখুন..."
          />
          <div className="composer-row">
            <label className="style">
              ঢং
              <select value={style} onChange={(event) => setStyle(event.target.value)}>
                {STYLES.map((item) => (
                  <option key={item.label} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <span className="count">{text.trim().length} / 4000</span>
          </div>
          <div className="actions">
            <button className="primary" type="submit" disabled={busy || !text.trim()}>
              {busy ? "বানানো হচ্ছে..." : "শুনুন"}
            </button>
            {audioUrl ? (
              <a className="download" href={audioUrl} download={fileName}>
                ডাউনলোড
              </a>
            ) : (
              <span className="download is-disabled">ডাউনলোড</span>
            )}
          </div>
          {error ? <p className="error">{error}</p> : null}
          {audioUrl ? (
            <audio className="player" controls autoPlay src={audioUrl} />
          ) : (
            <p className="hint">অডিও তৈরি হলে এখানে প্লেয়ার আসবে।</p>
          )}
        </section>

        <section className="voices">
          <div className="voice-head">
            <h2>ভয়েস</h2>
            <div className="filters">
              {FILTERS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={filter === item.id ? "chip is-on" : "chip"}
                  onClick={() => setFilter(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
          <div className="grid">
            {visibleVoices.map((item) => (
              <button
                key={item.id}
                type="button"
                className={voice === item.id ? "card is-selected" : "card"}
                onClick={() => setVoice(item.id)}
              >
                <span className="card-name">{item.id}</span>
                <span className="card-meta">
                  {item.gender === "female" ? "মহিলা" : "পুরুষ"} · {item.tone}
                </span>
              </button>
            ))}
          </div>
        </section>
      </form>
    </main>
  );
}
