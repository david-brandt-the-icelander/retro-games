// The pictures, the font, and a guard that the shipped game never names the arcade original or its cast.
import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { TREATS } from "../src/engine/rules";
import { DUST, FEATHER, HUNTERS, PALETTE, PUFFIN, PUFFIN_FALL, Sprite, TERN, TREAT_ART } from "../src/ui/art";
import { glyph } from "../src/ui/font";

const all: [string, Sprite][] = [
  ...PUFFIN.map((s, i) => [`puffin ${i}`, s] as [string, Sprite]),
  ...PUFFIN_FALL.map((s, i) => [`fall ${i}`, s] as [string, Sprite]),
  ...HUNTERS.flatMap((frames, k) => frames.map((s, i) => [`hunter ${k}/${i}`, s] as [string, Sprite])),
  ...TERN.map((s, i) => [`tern ${i}`, s] as [string, Sprite]),
  ...DUST.map((s, i) => [`dust ${i}`, s] as [string, Sprite]),
  ["feather", FEATHER],
  ...TREATS.map((t) => [t, TREAT_ART[t]] as [string, Sprite]),
];

test("every sprite is a rectangle drawn only in the palette's colours", () => {
  assert.equal(Object.keys(PALETTE).length, 16);
  for (const [name, s] of all) {
    const w = s.rows[0].length;
    for (const row of s.rows) {
      assert.equal(row.length, w, name);
      for (const ch of row) assert.ok(ch === "." || ch in PALETTE, `${name}: unknown colour ${ch}`);
    }
    assert.ok(s.rows.length <= 16 && w <= 16, `${name} fits a 16 × 16 cell`);
  }
});

test("the cast are four different animals, each two pictures that differ", () => {
  assert.equal(HUNTERS.length, 4);
  for (const frames of HUNTERS) { assert.equal(frames.length, 2); assert.notDeepEqual(frames[0].rows, frames[1].rows); }
  const shapes = new Set(HUNTERS.map((f) => f[0].rows.join("").replace(/[^.]/g, "#")));
  assert.equal(shapes.size, 4, "no two hunters share a shape");
});

test("the font draws every character the screens and the table use", () => {
  for (const ch of "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 .-'_!:+") assert.ok(glyph(ch), ch);
});

// SHA-256 of names that belong to the arcade original: its title, its cast and its publisher. Kept as hashes so this
// file does not itself spell them out.
const FORBIDDEN = new Set([
  "059804554aaea5535c62481f5a785084f963837148b1620a1304162e3101d594",
  "4eb7ef52a0e1337a674211b8ebd5709a92871d0f31e813d791cdd83ac56ff706",
  "534a82600522614f7634f2bf6dd4f79e37cda6f57b58b1bd711601030bb0c7e2",
  "fb5456fc90e64cf2a79e7930a1797f650b06350fb279b5794e1084ad4f282947",
  "6f2a1cd43121d005f0d30a1ecba4caa666c617b95c30361a6e50ac16d3dce185",
  "90ada512bbf0cbbffa37dbe29e42a0045ac41180b74029e8c54df12861a03d1e",
  "e1bec087e777e94ae726031ad4c17efc14911bbe08d6a3d75c2e33215f50e41c",
  "15cf4d48b3c1ff8b2f4a30af53067e2972e08ec1e85b801b4268e0161abe4ee0",
  "73bd4486e69489d3bf9c723cd0cad950d82cfd5b0e9a1070be934c2e11f2e685",
  "5519fb297175e0d5430ee77a6651d58793e97727f73808591e2b10e9edfec561",
  "6ea58342fd99fadc45c11828ffb12cdf35da148e96054c598e7c930c277fa732",
  "33b87960247f42effbab829d86419879b3c4692bc7cb5cb30bd0489cd92ef404",
  "2a0abe451aede7f7139e3b7be00c2adff97b5ef4a50c6b5f4a2165125b55cc15",
  "4b61c7d098567080bfeef9f7169fc5eb1256332c4e95035fd5f8b81af9d34ac4",
  "bbdee796896209d94505583ac7ef55e293df261392eb4a3fbe1b4fdcc3e799b4",
  "1820c4fe281092924518f8cf634021114aecf622cf4b0aef306b3da25e7334ac",
  "4a2192ccffef09885f72716aef6bd6067cb1fe75b4ca29867dfa86b1f6d102f2",
  "8422bd8b65dd9271357ad6b4387e7ac1bf82bd6f64419a57b265945faf1e49a6",
  "96bde009a39ca76073e88be1be654733b4e829f8f89588a9281d9a7f1dff261b"
]);

function* files(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) { if (name !== ".dev") yield* files(p); } else if (/\.(ts|html|css|svg|sql)$/.test(name)) yield p;
  }
}

test("nothing the game ships names the arcade original or its cast", () => {
  const hash = (s: string) => createHash("sha256").update(s).digest("hex");
  for (const dir of ["src", "public", "worker"]) {
    for (const file of files(dir)) {
      const words = readFileSync(file, "utf8").toLowerCase().match(/[a-z]+(?:-[a-z]+)?/g) ?? [];
      for (let i = 0; i < words.length; i++) {
        for (const term of [words[i], words[i].replace("-", ""), `${words[i]} ${words[i + 1] ?? ""}`]) {
          assert.ok(!FORBIDDEN.has(hash(term)), `${file}: a name of the original (${term})`);
        }
      }
    }
  }
});

test("the guard does catch a planted name", () => {
  const planted = createHash("sha256").update(["cly", "de"].join("")).digest("hex");
  assert.ok(FORBIDDEN.has(planted));
});
