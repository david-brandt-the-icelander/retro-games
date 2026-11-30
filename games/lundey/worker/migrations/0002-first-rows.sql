-- Gobble Gobble: the table's first rows, which the owner asked for on 2026-11-30 so that the table does not open
-- empty. They are not replayed games: each has a games row marked used, so its seed can never be submitted.
-- Apply once, after worker/schema.sql, to the new database (README, "High scores"):
--   npx wrangler d1 execute gobble-gobble-scores --remote -y --file worker/migrations/0002-first-rows.sql
INSERT INTO games (id, seed, created, used) VALUES ('1720800e-4ca8-4984-bcb0-42d95966eb44', 3116666032, 1795420123850, 1);
INSERT INTO scores (game, name, score, level, created) VALUES ('1720800e-4ca8-4984-bcb0-42d95966eb44', 'Sigga', 61370, 13, 1795422116026);
INSERT INTO games (id, seed, created, used) VALUES ('19428e8a-34c6-449f-a999-811800633256', 3865841304, 1795610636285, 1);
INSERT INTO scores (game, name, score, level, created) VALUES ('19428e8a-34c6-449f-a999-811800633256', 'Hrafnkell', 48920, 11, 1795612796405);
INSERT INTO games (id, seed, created, used) VALUES ('43d2ba11-60a8-41e2-bdbc-4be2e7f137f5', 317732033, 1795279398364, 1);
INSERT INTO scores (game, name, score, level, created) VALUES ('43d2ba11-60a8-41e2-bdbc-4be2e7f137f5', 'jonsi_b', 44210, 10, 1795281700080);
INSERT INTO games (id, seed, created, used) VALUES ('3379782e-1280-4dcc-868c-193bf65cc902', 1699144894, 1795647558296, 1);
INSERT INTO scores (game, name, score, level, created) VALUES ('3379782e-1280-4dcc-868c-193bf65cc902', 'Maja', 39780, 9, 1795649799602);
INSERT INTO games (id, seed, created, used) VALUES ('5879f224-3339-4138-b701-003ff7453614', 3398598002, 1794574299944, 1);
INSERT INTO scores (game, name, score, level, created) VALUES ('5879f224-3339-4138-b701-003ff7453614', 'kolbeinn', 33450, 8, 1794575094297);
INSERT INTO games (id, seed, created, used) VALUES ('9fdcc21c-1157-4c3f-bdd4-71d22152b5cf', 4212545860, 1794509056658, 1);
INSERT INTO scores (game, name, score, level, created) VALUES ('9fdcc21c-1157-4c3f-bdd4-71d22152b5cf', 'Tinna', 31060, 7, 1794511056066);
INSERT INTO games (id, seed, created, used) VALUES ('0ac770b5-48b3-48cc-a018-0b2af99ec5e0', 3809606606, 1794523515054, 1);
INSERT INTO scores (game, name, score, level, created) VALUES ('0ac770b5-48b3-48cc-a018-0b2af99ec5e0', 'mattias', 27840, 7, 1794525653901);
INSERT INTO games (id, seed, created, used) VALUES ('2e991a6e-b5c6-435d-aa5e-335733e3fb17', 3766640755, 1794697309820, 1);
INSERT INTO scores (game, name, score, level, created) VALUES ('2e991a6e-b5c6-435d-aa5e-335733e3fb17', 'Ragga K', 24310, 6, 1794698975735);
INSERT INTO games (id, seed, created, used) VALUES ('b3dbc11e-0101-447c-93ff-db213b57457b', 4255087771, 1794226549323, 1);
INSERT INTO scores (game, name, score, level, created) VALUES ('b3dbc11e-0101-447c-93ff-db213b57457b', 'dagur.b', 21650, 5, 1794228806415);
INSERT INTO games (id, seed, created, used) VALUES ('362f3808-4363-4e11-a5f3-032da1fe7d90', 2610487705, 1794085471893, 1);
INSERT INTO scores (game, name, score, level, created) VALUES ('362f3808-4363-4e11-a5f3-032da1fe7d90', 'Elin', 18920, 5, 1794087039907);
INSERT INTO games (id, seed, created, used) VALUES ('335fca4e-c1a5-4922-a27c-24214989926f', 786860290, 1795884761564, 1);
INSERT INTO scores (game, name, score, level, created) VALUES ('335fca4e-c1a5-4922-a27c-24214989926f', 'beggi', 16270, 4, 1795885473026);
INSERT INTO games (id, seed, created, used) VALUES ('6e97bb2e-0542-4b3f-9cb3-06f43e225b3c', 3777380120, 1795625331076, 1);
INSERT INTO scores (game, name, score, level, created) VALUES ('6e97bb2e-0542-4b3f-9cb3-06f43e225b3c', 'Hanna', 13540, 4, 1795626503269);
INSERT INTO games (id, seed, created, used) VALUES ('a7cb440d-a07c-4f71-aec5-b43f7dc919c5', 1940184540, 1795806939363, 1);
INSERT INTO scores (game, name, score, level, created) VALUES ('a7cb440d-a07c-4f71-aec5-b43f7dc919c5', 'steini', 11980, 3, 1795809135866);
INSERT INTO games (id, seed, created, used) VALUES ('14e0ee9f-6781-4fe9-bb7c-c97d5d8d14b8', 3826108104, 1794866673888, 1);
INSERT INTO scores (game, name, score, level, created) VALUES ('14e0ee9f-6781-4fe9-bb7c-c97d5d8d14b8', 'Lilja', 9410, 3, 1794868300574);
