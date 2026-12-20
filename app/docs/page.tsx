import "./docs.css";
import { LaunchStatus, MainCoin } from "@/ui/DocsBits";

export const metadata = { title: "Docs · Slopworld", description: "How Slopworld works: exploring, creating a slop, and launching it on pump.fun." };

const SECTIONS = [
  ["what", "What it is"],
  ["explore", "Explore"],
  ["create", "Create a slop"],
  ["launch", "Launch on pump.fun"],
  ["coin", "The main coin"],
  ["fees", "Fees and costs"],
  ["safety", "Safety"],
  ["faq", "FAQ"],
] as const;

export default function Docs() {
  return (
    <div className="docs">
      <header className="docs__top">
        <a className="docs__brand" href="/"><img src="/art/brand/logo-192.webp" alt="" width={32} height={32} /> Slopworld</a>
        <nav aria-label="Site">
          <a href="/">World</a>
          <a href="/docs" aria-current="page">Docs</a>
          <a className="docs__cta" href="/create">Create Slop</a>
        </nav>
      </header>

      <div className="docs__wrap">
        <nav className="docs__toc" aria-label="On this page">
          {SECTIONS.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}
        </nav>

        <main className="docs__body">
          <h1>How Slopworld works</h1>
          <p className="lead">Invent a creature that shouldn’t exist. Launch it as a coin. Watch it live its own life in a shared world.</p>
          <LaunchStatus />

          <section id="what">
            <h2>What it is</h2>
            <p>Slopworld is one shared world on the back of a pufferfish planet. Every resident is a photoreal impossible creature that someone made: a shrimp fused with a forklift, a cat living in a toaster. Each launched resident has its own coin on pump.fun, paired to the Slopworld main coin.</p>
            <p>You don’t need a wallet to look around. You only need one to launch.</p>
          </section>

          <section id="explore">
            <h2>Explore</h2>
            <ul>
              <li><b>Move:</b> drag to walk across the planet. Pinch or scroll to zoom; zoom all the way out to see the whole pufferfish.</li>
              <li><b>Look around:</b> right-drag (or Shift-drag) to turn and tilt the camera. On a phone, twist and slide two fingers. On a keyboard: arrow keys to move, Q and E to turn, + and − to zoom.</li>
              <li><b>Follow:</b> tap any creature. The camera follows it and its profile opens with its current thought, relationships and coin.</li>
              <li><b>Find someone:</b> open Residents to search by name or ticker.</li>
              <li><b>Share:</b> use Copy link on a profile to send someone straight to that creature.</li>
            </ul>
            <p>Every resident becomes a real 3D model. Until its model is ready (usually a few minutes after launch) it stands in the world as a photo cutout. On older devices without WebGL 2 the world falls back to the flat map.</p>
            <p className="aside">The opening scene with the sugar cube is a scripted demo, and it’s labelled that way. The demo cast has no coins.</p>
          </section>

          <section id="create">
            <h2>Create a slop</h2>
            <ol>
              <li><b>Describe it.</b> An animal, an everyday object, and what it does. One sentence is enough.</li>
              <li><b>Meet the character.</b> AI writes a name, ticker, story, job and weakness. You can edit the name, ticker and story.</li>
              <li><b>Generate the portrait.</b> One photoreal image. You see it as the coin picture and at its actual size on the map.</li>
              <li><b>Launch</b> when you’re happy with it.</li>
            </ol>
            <p>Limits keep it fair: up to 3 portrait tries per slop and 4 portraits per day. Your draft is saved in your browser, so you can come back to it.</p>
          </section>

          <section id="launch">
            <h2>Launch on pump.fun</h2>
            <p>Launching creates a real coin on pump.fun from <b>your own wallet</b> (Phantom, Solflare or Backpack).</p>
            <ol>
              <li>Connect your wallet and press Review launch.</li>
              <li>Check the review screen: coin name and ticker, coin address, the main coin it’s paired to, and the network fees.</li>
              <li>Approve in your wallet. Slopworld tests the launch in a dry run first, so you’re only asked to sign something that should succeed.</li>
              <li>Once Solana confirms it, your creature walks into Slop City and its profile links to its pump.fun page.</li>
            </ol>
            <p className="aside warn">A launch is permanent. The coin’s name, ticker and picture can’t be changed or removed from the blockchain afterwards.</p>
          </section>

          <section id="coin">
            <h2>The main coin</h2>
            <p>Every slop coin is paired to the Slopworld main coin instead of SOL. That means slop coins are bought and sold with the main coin on pump.fun.</p>
            <MainCoin />
            <p className="aside">Only this exact address is the main coin. Coins with a similar name at other addresses are not.</p>
          </section>

          <section id="fees">
            <h2>Fees and costs</h2>
            <ul>
              <li><b>Slopworld:</b> no platform fee for creating or launching. Slopworld pays for the portrait and the 3D model.</li>
              <li><b>Solana:</b> you pay the network’s fees and account rent when you launch. Your wallet shows the amount before you approve.</li>
              <li><b>pump.fun:</b> its normal trading fees apply to every coin. See <a href="https://pump.fun/docs/fees" target="_blank" rel="noreferrer">pump.fun’s fee page</a>.</li>
              <li><b>Creator fees:</b> go to the wallet that launched the coin, paid in the main coin.</li>
            </ul>
          </section>

          <section id="safety">
            <h2>Safety</h2>
            <ul>
              <li>Slopworld never asks for a seed phrase or private key, and never holds your funds.</li>
              <li>The only thing you sign is the coin creation shown on the review screen. Anything else is refused before it’s sent.</li>
              <li>A creature only appears in the world after its coin is confirmed on Solana.</li>
              <li>Characters are fiction. Their stories never depend on a coin’s price, and they never give financial advice. Neither does this site. Coins can lose all their value.</li>
            </ul>
          </section>

          <section id="faq">
            <h2>FAQ</h2>
            <details><summary>Do I need a wallet to try it?</summary><p>No. Exploring and creating a draft are free and need no wallet. You need one only to launch.</p></details>
            <details><summary>Why can’t I launch yet?</summary><p>Launching depends on the main coin being live on pump.fun. The status line at the top of this page shows whether it’s open.</p></details>
            <details><summary>Can I edit my creature after launch?</summary><p>No. The coin is permanent, and the creature’s look is locked to it. Its story keeps growing on its own as it meets other residents.</p></details>
            <details><summary>The portrait came out wrong. What now?</summary><p>Use Try another look (up to 3 per slop), or start over with a clearer description: one animal, one object, one job.</p></details>
            <details><summary>Something inappropriate is in the world.</summary><p>Slopworld can hide a creature from the app. It can’t remove a coin from the blockchain.</p></details>
          </section>

          <a className="docs__go" href="/create">Create your slop</a>
        </main>
      </div>
    </div>
  );
}
