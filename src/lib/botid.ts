// Vercel BotID guard (BUILD-SPEC §3.5). Resilient wrapper: blocks confirmed bots on the
// sensitive routes (AI, downloads, checkout) and fails OPEN when BotID isn't fully wired,
// so the hard gates (auth + entitlement + rate limit + Vercel Firewall) always apply.
//
// Full strength needs the client instrumentation too: wrap next.config with `withBotId`
// and mount <BotIdClient> with the protected paths. Server checks still add value alone.

/** Returns true if the request is a confirmed bot and should be blocked. */
export async function isBlockedBot(): Promise<boolean> {
  try {
    const mod = (await import("botid/server")) as { checkBotId?: () => Promise<{ isBot: boolean }> };
    if (!mod.checkBotId) return false;
    const v = await mod.checkBotId();
    return !!v?.isBot;
  } catch {
    return false; // BotID unavailable → defer to the other gates
  }
}
