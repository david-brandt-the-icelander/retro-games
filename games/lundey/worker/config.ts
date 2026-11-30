// Gobble Gobble's address on icelander.net (the game was called Lundey, and keeps its address), and the role the
// game is served under (any signed-in player). A module of its own: the Worker's main module may export nothing but
// its handler.
export const BASE = "/games/lundey";
export const ROLE = "games:play";
export const API = `${BASE}/api`;
export const SCORES_PAGE = `${BASE}/scores`;
/** Rows in the game's own table screen. */
export const TABLE_SIZE = 10;
/** Rows on the web page. */
export const PAGE_SIZE = 25;
/** An issued seed must be used within a day. */
export const SEED_LIFETIME_MS = 24 * 60 * 60 * 1000;
/** A recorded game is a few kilobytes a minute; this allows well over an hour. */
export const MAX_BODY_BYTES = 2_000_000;
