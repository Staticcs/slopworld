// Server-only configuration. Never import from client components.
import "server-only";

const env = (k: string) => (process.env[k] ?? "").trim();

export const config = {
  mode: env("NEXT_PUBLIC_SLOP_MODE") || "demo",
  externalJobs: env("SLOP_EXTERNAL_JOBS_ENABLED") === "true",
  openrouter: {
    key: env("OPENROUTER_API_KEY"),
    textModel: env("OPENROUTER_TEXT_MODEL") || "google/gemini-3.8-flash",
    imageModel: env("OPENROUTER_IMAGE_MODEL") || "openai/gpt-image-2.6-sunburst",
    // Conservative defaults until the owner sets caps. Per-instance until Stage 4 workers hold them durably.
    dailyCapUsd: Number(env("SLOP_DAILY_SPEND_CAP_USD") || 2),
    perIpPerMinute: 6,
    imageDailyCapUsd: Number(env("SLOP_IMAGE_DAILY_CAP_USD") || 5),
    imagesPerIpPerDay: Number(env("SLOP_IMAGES_PER_IP_PER_DAY") || 4),
    imagesPerDraft: 3,
    imageEstimateUsd: Number(env("SLOP_IMAGE_ESTIMATE_USD") || 0.12),
  },
  supabase: {
    url: env("NEXT_PUBLIC_SUPABASE_URL"),
    anonKey: env("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
    serviceKey: env("SUPABASE_SERVICE_ROLE_KEY"),
  },
  solana: {
    network: env("NEXT_PUBLIC_SOLANA_NETWORK") || "mainnet-beta",
    rpcUrl: env("SOLANA_RPC_URL") || "https://api.mainnet-beta.solana.com",
    mainMint: env("SLOP_MAIN_MINT") || env("NEXT_PUBLIC_SLOP_MAIN_MINT"),
    productionTx: env("SLOP_PRODUCTION_TRANSACTIONS_ENABLED") === "true",
  },
};

export const aiEnabled = () => config.externalJobs && !!config.openrouter.key;
