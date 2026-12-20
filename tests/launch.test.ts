import { describe, expect, it, beforeAll } from "vitest";
import { ComputeBudgetProgram, Keypair, PublicKey, SystemProgram, TransactionInstruction, TransactionMessage, VersionedTransaction } from "@solana/web3.js";
import sharp from "sharp";

beforeAll(() => {
  process.env.SLOP_MAIN_MINT = "9eiXpuW3pmUW581RpqYf2UnNGmpf3CqqZVtQoYn9pump";
});

async function sol() { return import("@/server/solana"); }
const PUMP = new PublicKey("6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P");

function buildTx(payer: Keypair, mint: Keypair, extra: TransactionInstruction[] = [], signers = [payer, mint]) {
  const fakeCreate = new TransactionInstruction({
    programId: PUMP,
    keys: [{ pubkey: mint.publicKey, isSigner: true, isWritable: true }, { pubkey: payer.publicKey, isSigner: true, isWritable: true }],
    data: Buffer.from([1, 2, 3]),
  });
  const msg = new TransactionMessage({
    payerKey: payer.publicKey,
    recentBlockhash: "11111111111111111111111111111111",
    instructions: [ComputeBudgetProgram.setComputeUnitLimit({ units: 400000 }), fakeCreate, ...extra],
  }).compileToV0Message();
  const tx = new VersionedTransaction(msg);
  tx.sign(signers);
  return Buffer.from(tx.serialize()).toString("base64");
}

describe("relay check (only this draft's pump.fun create gets relayed)", () => {
  it("accepts a fully signed create from the expected payer and mint", async () => {
    const { checkSignedCreate } = await sol();
    const payer = Keypair.generate(), mint = Keypair.generate();
    expect(() => checkSignedCreate(buildTx(payer, mint), { creator: payer.publicKey.toBase58(), mint: mint.publicKey.toBase58() })).not.toThrow();
  });
  it("refuses a different fee payer", async () => {
    const { checkSignedCreate } = await sol();
    const payer = Keypair.generate(), mint = Keypair.generate();
    expect(() => checkSignedCreate(buildTx(payer, mint), { creator: Keypair.generate().publicKey.toBase58(), mint: mint.publicKey.toBase58() })).toThrow(/fee_payer/);
  });
  it("refuses a transaction that sneaks in a SOL transfer", async () => {
    const { checkSignedCreate } = await sol();
    const payer = Keypair.generate(), mint = Keypair.generate();
    const steal = SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: Keypair.generate().publicKey, lamports: 1_000_000 });
    expect(() => checkSignedCreate(buildTx(payer, mint, [steal]), { creator: payer.publicKey.toBase58(), mint: mint.publicKey.toBase58() })).toThrow(/unexpected_program/);
  });
  it("refuses a partially signed transaction", async () => {
    const { checkSignedCreate } = await sol();
    const payer = Keypair.generate(), mint = Keypair.generate();
    expect(() => checkSignedCreate(buildTx(payer, mint, [], [payer]), { creator: payer.publicKey.toBase58(), mint: mint.publicKey.toBase58() })).toThrow(/not_fully_signed/);
  });
});

describe("character output is sanitised", () => {
  it("cleans tickers and rejects empty characters", async () => {
    const { sanitizeTicker, validateCharacter } = await import("@/prompts/v1/character");
    expect(sanitizeTicker("$slop-dog 2!")).toBe("SLOPDOG2");
    expect(sanitizeTicker("abcdefghijklmnop")).toHaveLength(10);
    expect(validateCharacter({})).toBeNull();
    const c = validateCharacter({ name: "Heronmeter", ticker: "meter", visualDescription: "A heron.", home: "Mars", locomotion: "teleport", traits: { curiosity: 500 } });
    expect(c?.ticker).toBe("METER");
    expect(c?.home).toBe("Slop City");
    expect(c?.locomotion).toBe("walk");
    expect(c?.traits.curiosity).toBe(100);
  });
  it("makes URL-safe slugs that fit the database rule", async () => {
    const { slugFor } = await import("@/server/launch");
    const s = slugFor("Señor Forklift: The Return!!", "9eiXpuW3pmUW581RpqYf2UnNGmpf3CqqZVtQoYn9pump");
    expect(s).toMatch(/^[a-z0-9-]{2,40}$/);
  });
});

describe("cutout processing", () => {
  it("keys out a flat background, trims, and finds the foot point", async () => {
    const { processCutout, composeTokenImage } = await import("@/server/art");
    // a dark disc "creature" standing on a flat cream background (as if the model ignored transparency)
    const svg = `<svg width="512" height="512" xmlns="http://www.w3.org/2000/svg"><rect width="512" height="512" fill="#f3e6cf"/><ellipse cx="256" cy="300" rx="90" ry="150" fill="#5a2d14"/></svg>`;
    const png = await sharp(Buffer.from(svg)).png().toBuffer();
    const { cutout, meta, keyed } = await processCutout(png);
    expect(keyed).toBe(true);
    expect(meta.anchor[0]).toBeGreaterThan(0.4);
    expect(meta.anchor[0]).toBeLessThan(0.6);
    expect(meta.anchor[1]).toBeGreaterThan(0.85);
    const info = await sharp(cutout).metadata();
    expect(info.hasAlpha).toBe(true);
    const coin = await composeTokenImage(cutout);
    const ci = await sharp(coin).metadata();
    expect([ci.width, ci.height]).toEqual([1000, 1000]);
  });
});
