// The table's starting entries, merged in once (ScoreBook.seedOnce, under the storage key SEED_KEY) the first time the
// Durable Object is used after this is deployed. The other games' tables were seeded straight into their D1 databases;
// a Durable Object can only be written by its own code, so MEG's come in this way instead. Real scores already in the
// table are kept: these are merged in among them, and a later deploy never adds them again.
// Beginner, Veteran and Master mark round milestones; the rest sit between them, so real players climb past them.
import type { Row } from "./scores";

export const SEED_KEY = "seeded:2026-11-30";

const MARK = Date.UTC(2026, 10, 1);

export const SEED_ROWS: Row[] = [
  { name: "Master", score: 25_000, file: 6, created: MARK },
  { name: "KRISTJAN", score: 19_482, file: 5, created: 1795855355000 },
  { name: "Fridrik", score: 14_216, file: 5, created: 1795298182000 },
  { name: "Gummi K", score: 11_873, file: 4, created: 1795005004000 },
  { name: "Hrafn", score: 9_935, file: 4, created: 1795556380000 },
  { name: "Veteran", score: 8_000, file: 3, created: MARK },
  { name: "binni_b", score: 7_641, file: 3, created: 1793985549000 },
  { name: "kalli88", score: 6_108, file: 3, created: 1794774384000 },
  { name: "Gunna", score: 4_774, file: 2, created: 1795898257000 },
  { name: "Einar T", score: 3_986, file: 2, created: 1795303218000 },
  { name: "Palli", score: 2_845, file: 2, created: 1795126727000 },
  { name: "Nonni", score: 1_962, file: 1, created: 1795899467000 },
  { name: "IDA", score: 1_427, file: 1, created: 1795590507000 },
  { name: "Beginner", score: 1_000, file: 1, created: MARK },
  { name: "Lara", score: 868, file: 1, created: 1793640584000 },
];
