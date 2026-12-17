// ZEP 업로드용 zip 만들기: npm run zep:build
// 결과: zep-dist/cops-and-robbers-zep.zip (main.js + 스프라이트 + 위젯 HTML, 폴더 없이 파일만)
import { mkdirSync, readFileSync, writeFileSync, copyFileSync, readdirSync, existsSync } from "node:fs";
import { zipSync } from "fflate";
import { MAP_ROWS } from "../shared/map";

const OUT = "zep-dist";
mkdirSync(OUT, { recursive: true });

const src = readFileSync("zep/main.src.js", "utf8");
const marker = "/*__MAP_ROWS__*/ []";
if (!src.includes(marker)) throw new Error("main.src.js에서 맵 자리표시자를 찾지 못했어요");
// 준비된 맵: zep/maps/<이름>.txt (한 글자 = 한 칸, '//'로 시작하는 줄은 설명)
const LEGEND = "#.JRPTLC";
const presets = readdirSync("zep/maps")
  .filter((f) => f.endsWith(".txt"))
  .map((f) => {
    const rows = readFileSync(`zep/maps/${f}`, "utf8")
      .split(/\r?\n/)
      .filter((l) => l.trim() && !l.startsWith("//"));
    rows.forEach((r, i) => {
      if (r.length !== rows[0].length) throw new Error(`${f} ${i + 1}번째 줄 길이가 달라요 (${r.length} / ${rows[0].length})`);
      const bad = [...r].find((c) => !LEGEND.includes(c));
      if (bad) throw new Error(`${f} ${i + 1}번째 줄에 모르는 글자 '${bad}'`);
    });
    for (const need of "JRP") if (!rows.some((r) => r.includes(need))) throw new Error(`${f}에 '${need}' 칸이 없어요`);
    return { name: f.replace(/\.txt$/, ""), rows };
  });
const presetMarker = "/*__PRESETS__*/ []";
if (!src.includes(presetMarker)) throw new Error("main.src.js에서 준비된 맵 자리표시자를 찾지 못했어요");
const mainJs = src.replace(marker, JSON.stringify(MAP_ROWS, null, 2)).replace(presetMarker, JSON.stringify(presets));

const files: Record<string, Uint8Array> = {
  "main.js": new TextEncoder().encode(mainJs),
  "hud.html": readFileSync("zep/hud.html"),
  "items.html": readFileSync("zep/items.html"),
  "skill.html": readFileSync("zep/skill.html"),
  "radar.html": readFileSync("zep/radar.html"),
  "barrier.png": readFileSync("zep/barrier.png"),
  "police.png": readFileSync("client/public/sprites/police.png"),
  "thief.png": readFileSync("client/public/sprites/thief.png"),
};
writeFileSync(`${OUT}/main.js`, mainJs);
writeFileSync(`${OUT}/cops-and-robbers-zep.zip`, zipSync(files, { level: 9 }));
copyFileSync("zep/map-background.png", `${OUT}/map-background.png`);
console.log(`완료: ${OUT}/cops-and-robbers-zep.zip (${Object.keys(files).join(", ")})`);
console.log(`맵 배경 이미지: ${OUT}/map-background.png (${MAP_ROWS[0].length}x${MAP_ROWS.length}칸)`);
for (const p of presets) {
  const bg = ["png", "jpg"].map((ext) => `${p.name}-background.${ext}`).find((f) => existsSync(`zep/maps/${f}`));
  if (bg) copyFileSync(`zep/maps/${bg}`, `${OUT}/${bg}`);
  const fg = `${p.name}-foreground.png`;
  const hasFg = existsSync(`zep/maps/${fg}`);
  if (hasFg) copyFileSync(`zep/maps/${fg}`, `${OUT}/${fg}`);
  console.log(`준비된 맵: ${p.name} (${p.rows[0].length}x${p.rows.length}칸)${bg ? `, 배경 ${OUT}/${bg}` : ""}${hasFg ? `, 앞 화면 ${OUT}/${fg}` : ""}`);
}
