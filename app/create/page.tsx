"use client";
import { useEffect, useState } from "react";
import "./create.css";

// Stage 1 entry point for the creation studio. The full Idea → Look → Personality → Review → Launch
// flow (with generation jobs) is Stage 3. Nothing here calls a model or spends money.
const IDEAS = [
  { creature: "heron", object: "parking meter", pitch: "A heron charges the tide for overstaying." },
  { creature: "tortoise", object: "vending machine", pitch: "A tortoise dispenses one crisp packet per hour." },
  { creature: "goat", object: "office chair", pitch: "A goat on castors who refuses to leave the meeting." },
  { creature: "pelican", object: "filing cabinet", pitch: "A pelican that swallows paperwork and files it by smell." },
  { creature: "hedgehog", object: "hairbrush", pitch: "A hedgehog with strong opinions about your fringe." },
  { creature: "walrus", object: "espresso grinder", pitch: "A walrus who grinds beans with his tusks, loudly." },
];

export default function CreatePage() {
  const [offset, setOffset] = useState(0);
  const [idea, setIdea] = useState("");
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    // restore after hydration so the prerendered HTML and the first client render match
    const id = window.requestAnimationFrame(() => {
      const d = window.localStorage.getItem("slop:draft");
      if (d) setIdea(d);
    });
    return () => window.cancelAnimationFrame(id);
  }, []);
  const three = [0, 1, 2].map((i) => IDEAS[(offset + i) % IDEAS.length]);
  return (
    <div className="create">
      <header className="create__top">
        <a href="/" className="create__back">← Back to Slop City</a>
      </header>
      <div className="create__banner">
        <img src="/art/brand/slopworld-banner.webp" alt="Slopworld: a shrimp forklift, a toaster cat, a winged hippo, a pufferfish planet, a burger frog, a banana giraffe, a goose in a sports car and a disco-ball octopus floating over Earth." />
      </div>
      <main className="create__main">
        <h1>What should exist that absolutely shouldn’t?</h1>
        <div className="create__ideas">
          {three.map((s) => (
            <button key={s.pitch} type="button" onClick={() => setIdea(`${s.creature} × ${s.object}: ${s.pitch}`)}>
              <b>{s.creature} × {s.object}</b>
              <span>{s.pitch}</span>
            </button>
          ))}
        </div>
        <div className="create__row">
          <button type="button" className="surprise" onClick={() => setOffset((o) => (o + 3) % IDEAS.length)}>Surprise me</button>
        </div>
        <label className="create__field">
          <span>Your idea</span>
          <textarea value={idea} onChange={(e) => { setIdea(e.target.value); setSaved(false); }} rows={3} maxLength={280} placeholder="A capybara with an espresso boiler growing along its back…" />
        </label>
        <div className="create__row">
          <button type="button" className="save" onClick={() => { window.localStorage.setItem("slop:draft", idea); setSaved(true); }} disabled={!idea.trim()}>
            {saved ? "Draft saved on this device" : "Save draft"}
          </button>
        </div>
        <p className="create__note">
          The full studio (field locks, rerolls, the Slop Meter, portrait and cutout generation, launch) arrives in Stage 3.
          Nothing on this page calls an AI model or costs anything.
        </p>
      </main>
    </div>
  );
}
