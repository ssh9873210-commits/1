// ZEP 업로드용 zip 만들기: npm run zep:build
// 결과: zep-dist/cops-and-robbers-zep.zip (main.js + 스프라이트 + 위젯 HTML, 폴더 없이 파일만)
import { mkdirSync, readFileSync, writeFileSync, copyFileSync } from "node:fs";
import { zipSync } from "fflate";
import { MAP_ROWS } from "../shared/map";

const OUT = "zep-dist";
mkdirSync(OUT, { recursive: true });

const src = readFileSync("zep/main.src.js", "utf8");
const marker = "/*__MAP_ROWS__*/ []";
if (!src.includes(marker)) throw new Error("main.src.js에서 맵 자리표시자를 찾지 못했어요");
const mainJs = src.replace(marker, JSON.stringify(MAP_ROWS, null, 2));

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
