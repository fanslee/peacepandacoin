/* Peace Core: Black Rain — global leaderboard config
 *
 * Same Supabase project as the PeacePandaCoin match-3 board (us-west-2, Oregon).
 * The key below is the publishable (anon) key: it can only call the four
 * security-definer functions, never read or write tables directly.
 *
 * Set enabled to false (or delete this file's <script> tag) to run the game
 * 100% offline with the local Coin Board only.
 */
window.PPC_CORE_SUPABASE = {
  url: 'https://hakneobsuucsavweheak.supabase.co',
  key: 'sb_publishable_LgCutZFaOhJ8JGyWmEfeMg_9p5ulVAt',
  enabled: true
};

/* Lives + ads (100% static, no server side)
 *
 * lives          — revives per run before the run really ends
 * adRewardLives  — lives granted each time a player finishes the ad break
 * adWatchSeconds — the visible countdown; the ad must stay on screen that long
 *
 * The countdown is not a gate that "sells" an ad view. AdSense does not offer
 * rewarded video, and paying players to click is against AdSense policy, so the
 * reward is tied to the waiting time, never to a click.
 */
window.PPC_RULES = {
  lives: 12,
  adRewardLives: 3,
  adWatchSeconds: 5
};

/* AdSense — same publisher as the hub; ads.txt lives at the domain root. */
window.PPC_ADS = {
  client: 'ca-pub-6287873141294419',
  slots: {
    lobby: '1338418855',
    result: '6825683285'
  },
  enabled: true
};
