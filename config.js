// PESTEL — settings you can change without touching the game code.
window.PESTEL = {
  SUPABASE_URL: "https://ifopuidoizqmnmwgrpav.supabase.co",
  SUPABASE_KEY: "sb_publishable_8PMcDm2pza71e_oIxWlg5w_bSTvRlCj", // publishable key, safe in the browser
  TABLE: "pestel_rooms",

  IDEA_SECONDS: 30,     // pick 1 emoji for the PESTEL factor
  FEATURE_SECONDS: 45,  // pick up to 3 emojis for the product feature
  PITCH_SECONDS: 30,    // each player explains their emoji
  DRAW_SECONDS: 30,     // the Host draws the winning feature onto the product
  SKETCH_SECONDS: 60,   // first drawing of the product
  MAX_FEATURE_EMOJIS: 3,
  MAX_PLAYERS: 12,
  POLL_MS: 1500         // how often each phone checks for updates
};
