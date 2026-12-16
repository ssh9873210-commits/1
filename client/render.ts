// 2D 그리기
// 맵은 처음에 한 번만 오프스크린 캔버스에 그려 두고, 매 프레임 보이는 부분만 복사해요 (느린 기기 대비).
import { MAP_ROWS } from "../shared/map";
import { MAP_H, MAP_W, TILE, WORLD_H, WORLD_W, findTiles, type Role } from "../shared/game";
import { drawSprite, pickFrame, spritesReady, type Anim, type Facing, type SheetName } from "./sprites";

const at = (x: number, y: number) => (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H ? "X" : MAP_ROWS[y][x]);

/** 칸 좌표로 정해지는 고정 난수 (매번 같은 맵 모양이 나오도록) */
function rand(x: number, y: number, salt = 0): number {
  let h = (x * 374761393 + y * 668265263 + salt * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v + amt)));
  return `rgb(${c(n >> 16)},${c((n >> 8) & 255)},${c(n & 255)})`;
}

const GRASS = "#7cc653";
const ROAD = "#7d828e";
const PLAZA = "#e6d9bb";
const WATER = "#4ba3dc";
const ROOFS = ["#d95b4f", "#4f7fd6", "#57a56b", "#d98a3c", "#8d6cc4", "#c95c86", "#3f9ca6"];
const WALLS = ["#f3e6cc", "#e9d2b4", "#f1efe8", "#e6dccf"];

const isRoadLike = (c: string) => c === "," || c === ":" || c === "R" || c === "P";

// ------------------------------------------------------------------ 바닥

function drawGrass(g: CanvasRenderingContext2D, tx: number, ty: number) {
  const px = tx * TILE;
  const py = ty * TILE;
  g.fillStyle = shade(GRASS, (rand(tx, ty) - 0.5) * 4);
  g.fillRect(px, py, TILE, TILE);
  // 풀잎
  for (let i = 0; i < 5; i++) {
    const r = rand(tx, ty, i + 1);
    const x = px + Math.floor(rand(tx, ty, i + 11) * 28) + 2;
    const y = py + Math.floor(rand(tx, ty, i + 21) * 26) + 3;
    g.fillStyle = r < 0.5 ? "#6ab345" : "#93d86a";
    g.fillRect(x, y, 2, 3);
    g.fillRect(x + (r < 0.5 ? -1 : 1), y - 1, 1, 2);
  }
  if (rand(tx, ty, 99) < 0.06) {
    g.fillStyle = "#b9b4a6";
    g.fillRect(px + 10 + rand(tx, ty, 98) * 12, py + 12 + rand(tx, ty, 97) * 12, 4, 3);
  }
}

function drawFlowers(g: CanvasRenderingContext2D, tx: number, ty: number) {
  const colors = ["#ff7eb6", "#ffd93b", "#ffffff", "#b58cff", "#ff8a5c"];
  for (let i = 0; i < 4; i++) {
    const x = tx * TILE + 5 + rand(tx, ty, i + 40) * 22;
    const y = ty * TILE + 5 + rand(tx, ty, i + 50) * 22;
    g.fillStyle = colors[Math.floor(rand(tx, ty, i + 60) * colors.length)];
    g.fillRect(x - 2, y, 2, 2);
    g.fillRect(x + 2, y, 2, 2);
    g.fillRect(x, y - 2, 2, 2);
    g.fillRect(x, y + 2, 2, 2);
    g.fillStyle = "#ffcf33";
    g.fillRect(x, y, 2, 2);
  }
}

function drawRoad(g: CanvasRenderingContext2D, tx: number, ty: number) {
  const px = tx * TILE;
  const py = ty * TILE;
  g.fillStyle = shade(ROAD, (rand(tx, ty) - 0.5) * 6);
  g.fillRect(px, py, TILE, TILE);
  for (let i = 0; i < 6; i++) {
    g.fillStyle = rand(tx, ty, i + 70) < 0.5 ? "#727783" : "#8a8f9a";
    g.fillRect(px + rand(tx, ty, i + 80) * 30, py + rand(tx, ty, i + 90) * 30, 2, 2);
  }
  // 연석 (길 가장자리)
  g.fillStyle = "#c8cbd2";
  if (!isRoadLike(at(tx, ty - 1))) g.fillRect(px, py, TILE, 3);
  if (!isRoadLike(at(tx, ty + 1))) g.fillRect(px, py + TILE - 3, TILE, 3);
  if (!isRoadLike(at(tx - 1, ty))) g.fillRect(px, py, 3, TILE);
  if (!isRoadLike(at(tx + 1, ty))) g.fillRect(px + TILE - 3, py, 3, TILE);
  // 2차선 도로 중앙선 (점선)
  g.fillStyle = "#f4d35e";
  const road = (c: string) => c === ",";
  if (road(at(tx, ty + 1)) && !road(at(tx, ty - 1)) && !road(at(tx, ty + 2)) && road(at(tx - 1, ty)) && tx % 2 === 0) {
    g.fillRect(px + 4, py + TILE - 1, 18, 2);
  }
  if (road(at(tx + 1, ty)) && !road(at(tx - 1, ty)) && !road(at(tx + 2, ty)) && road(at(tx, ty - 1)) && ty % 2 === 0) {
    g.fillRect(px + TILE - 1, py + 4, 2, 18);
  }
}

function drawSlabs(g: CanvasRenderingContext2D, tx: number, ty: number, base: string, line: string) {
  const px = tx * TILE;
  const py = ty * TILE;
  for (let j = 0; j < 2; j++) {
    for (let i = 0; i < 2; i++) {
      g.fillStyle = shade(base, (rand(tx * 2 + i, ty * 2 + j, 5) - 0.5) * 14);
      g.fillRect(px + i * 16, py + j * 16, 16, 16);
    }
  }
  g.fillStyle = line;
  g.fillRect(px, py, TILE, 1);
  g.fillRect(px, py + 16, TILE, 1);
  g.fillRect(px + ((ty % 2) * 8), py, 1, TILE);
  g.fillRect(px + 16 + ((ty % 2) * 8), py, 1, TILE);
}

function drawPoliceFloor(g: CanvasRenderingContext2D, tx: number, ty: number) {
  const px = tx * TILE;
  const py = ty * TILE;
  g.fillStyle = "#5b7fc4";
  g.fillRect(px, py, TILE, TILE);
  g.fillStyle = "#6a8fd6";
  g.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
  g.strokeStyle = "rgba(255,255,255,.55)";
  g.lineWidth = 2;
  if (at(tx - 1, ty) !== "P") line(g, px + 1, py, px + 1, py + TILE);
  if (at(tx + 1, ty) !== "P") line(g, px + TILE - 1, py, px + TILE - 1, py + TILE);
  if (at(tx, ty - 1) !== "P") line(g, px, py + 1, px + TILE, py + 1);
  if (at(tx, ty + 1) !== "P") line(g, px, py + TILE - 1, px + TILE, py + TILE - 1);
}

function line(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) {
  g.beginPath();
  g.moveTo(x0, y0);
  g.lineTo(x1, y1);
  g.stroke();
}

function drawWater(g: CanvasRenderingContext2D, tx: number, ty: number) {
  const px = tx * TILE;
  const py = ty * TILE;
  g.fillStyle = WATER;
  g.fillRect(px, py, TILE, TILE);
  const w = (x: number, y: number) => at(x, y) === "W";
  // 가장자리: 모래 + 얕은 물
  g.fillStyle = "#e7d49e";
  if (!w(tx, ty - 1)) g.fillRect(px, py, TILE, 5);
  if (!w(tx, ty + 1)) g.fillRect(px, py + TILE - 5, TILE, 5);
  if (!w(tx - 1, ty)) g.fillRect(px, py, 5, TILE);
  if (!w(tx + 1, ty)) g.fillRect(px + TILE - 5, py, 5, TILE);
  g.fillStyle = "#7cc3ec";
  if (!w(tx, ty - 1)) g.fillRect(px + (w(tx - 1, ty) ? 0 : 5), py + 5, TILE - (w(tx - 1, ty) ? 0 : 5) - (w(tx + 1, ty) ? 0 : 5), 4);
  if (!w(tx - 1, ty)) g.fillRect(px + 5, py + (w(tx, ty - 1) ? 0 : 5), 4, TILE - (w(tx, ty - 1) ? 0 : 5) - (w(tx, ty + 1) ? 0 : 5));
  // 물결
  g.fillStyle = "rgba(255,255,255,.55)";
  if (rand(tx, ty, 3) < 0.6) {
    const x = px + 8 + rand(tx, ty, 4) * 12;
    const y = py + 10 + rand(tx, ty, 5) * 12;
    g.fillRect(x, y, 7, 2);
    g.fillRect(x + 3, y + 4, 5, 2);
  }
  // 연잎
  if (rand(tx, ty, 6) < 0.18 && w(tx - 1, ty) && w(tx + 1, ty) && w(tx, ty - 1) && w(tx, ty + 1)) {
    g.fillStyle = "#3f9a4a";
    g.beginPath();
    g.arc(px + 16, py + 16, 7, 0.4, Math.PI * 2);
    g.lineTo(px + 16, py + 16);
    g.fill();
    g.fillStyle = "#ff9ec8";
    g.fillRect(px + 14, py + 13, 4, 4);
  }
}

// ------------------------------------------------------------------ 물체

type Rect = { x: number; y: number; w: number; h: number };

/** 붙어 있는 같은 글자 칸들을 묶어서 사각형으로 */
function components(ch: string): Rect[] {
  const seen = new Set<number>();
  const out: Rect[] = [];
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      if (at(x, y) !== ch || seen.has(y * MAP_W + x)) continue;
      let minX = x, maxX = x, minY = y, maxY = y;
      const stack = [[x, y]];
      seen.add(y * MAP_W + x);
      while (stack.length) {
        const [cx, cy] = stack.pop()!;
        minX = Math.min(minX, cx); maxX = Math.max(maxX, cx);
        minY = Math.min(minY, cy); maxY = Math.max(maxY, cy);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = cx + dx, ny = cy + dy;
          if (at(nx, ny) === ch && !seen.has(ny * MAP_W + nx)) {
            seen.add(ny * MAP_W + nx);
            stack.push([nx, ny]);
          }
        }
      }
      out.push({ x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 });
    }
  }
  return out;
}

function drawBuilding(g: CanvasRenderingContext2D, b: Rect, index: number) {
  const px = b.x * TILE;
  const py = b.y * TILE;
  const pw = b.w * TILE;
  const ph = b.h * TILE;
  const roof = ROOFS[Math.floor(rand(b.x, b.y, 7) * ROOFS.length)];
  const wall = WALLS[index % WALLS.length];
  const wallH = b.h >= 3 ? 26 : 18; // 아래쪽 벽면 높이
  const roofH = ph - wallH;

  // 벽면
  g.fillStyle = wall;
  g.fillRect(px, py + roofH, pw, wallH);
  g.fillStyle = shade(wall, -40);
  g.fillRect(px, py + ph - 3, pw, 3);
  // 창문과 문
  const doorTile = Math.floor(b.w / 2);
  for (let i = 0; i < b.w; i++) {
    const wx = px + i * TILE;
    const wy = py + roofH + 5;
    if (i === doorTile) {
      g.fillStyle = "#7a4a2a";
      g.fillRect(wx + 9, wy - 1, 14, wallH - 6);
      g.fillStyle = "#5c361d";
      g.fillRect(wx + 9, wy - 1, 14, 2);
      g.fillStyle = "#f4c542";
      g.fillRect(wx + 19, wy + 8, 2, 2);
    } else {
      g.fillStyle = shade(wall, -55);
      g.fillRect(wx + 7, wy, 18, Math.min(13, wallH - 10));
      g.fillStyle = "#a8dcf5";
      g.fillRect(wx + 8, wy + 1, 16, Math.min(11, wallH - 12));
      g.fillStyle = "rgba(255,255,255,.7)";
      g.fillRect(wx + 9, wy + 2, 4, 3);
      g.fillStyle = shade(wall, -55);
      g.fillRect(wx + 15, wy, 2, Math.min(13, wallH - 10));
    }
  }

  // 지붕 (위쪽은 밝게, 아래쪽은 어둡게 → 경사진 느낌)
  const ridge = Math.round(roofH * 0.45);
  g.fillStyle = shade(roof, -45);
  g.fillRect(px - 2, py - 2, pw + 4, roofH + 4);
  g.fillStyle = shade(roof, 18);
  g.fillRect(px, py, pw, ridge);
  g.fillStyle = roof;
  g.fillRect(px, py + ridge, pw, roofH - ridge);
  // 기와 줄무늬
  g.fillStyle = "rgba(0,0,0,.12)";
  for (let y = py + 6; y < py + roofH - 2; y += 7) {
    g.fillRect(px, y, pw, 1);
    for (let x = px + ((y / 7) % 2 ? 4 : 10); x < px + pw; x += 12) g.fillRect(x, y - 6, 1, 6);
  }
  // 용마루
  g.fillStyle = shade(roof, 40);
  g.fillRect(px, py + ridge - 2, pw, 3);
  g.fillStyle = shade(roof, -60);
  g.fillRect(px, py + roofH - 3, pw, 3);
  // 굴뚝
  if (rand(b.x, b.y, 8) < 0.5 && b.w >= 4) {
    const cx = px + pw - 22;
    g.fillStyle = "#8a5a44";
    g.fillRect(cx, py + 3, 10, 12);
    g.fillStyle = "#6b4535";
    g.fillRect(cx - 1, py + 2, 12, 3);
  }
}

function drawTree(g: CanvasRenderingContext2D, tx: number, ty: number) {
  const cx = tx * TILE + 16;
  const cy = ty * TILE + 12;
  const tone = (rand(tx, ty, 30) - 0.5) * 24;
  g.fillStyle = "#6b4528";
  g.fillRect(cx - 3, cy + 8, 6, 12);
  g.fillStyle = shade("#2c6b34", tone);
  g.beginPath();
  g.arc(cx, cy, 15, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = shade("#3f8f45", tone);
  g.beginPath();
  g.arc(cx - 1, cy - 1, 12.5, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = shade("#5cb25a", tone);
  g.beginPath();
  g.arc(cx - 4, cy - 5, 6, 0, Math.PI * 2);
  g.arc(cx + 5, cy - 2, 4, 0, Math.PI * 2);
  g.fill();
  if (rand(tx, ty, 31) < 0.3) {
    g.fillStyle = "#e8483b"; // 열매
    g.fillRect(cx + 4, cy + 3, 3, 3);
    g.fillRect(cx - 7, cy + 1, 3, 3);
  }
}

function drawBush(g: CanvasRenderingContext2D, tx: number, ty: number) {
  const px = tx * TILE;
  const py = ty * TILE;
  g.fillStyle = "#2f7337";
  for (const [x, y, r] of [[9, 18, 9], [22, 18, 9], [16, 12, 10]]) {
    g.beginPath();
    g.arc(px + x, py + y, r, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = "#47994c";
  for (const [x, y, r] of [[9, 16, 7], [22, 16, 7], [16, 10, 8]]) {
    g.beginPath();
    g.arc(px + x, py + y, r, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = "#6cc26b";
  g.fillRect(px + 12, py + 6, 4, 3);
  g.fillRect(px + 6, py + 12, 3, 2);
  if (rand(tx, ty, 40) < 0.5) {
    g.fillStyle = rand(tx, ty, 41) < 0.5 ? "#ff8fc0" : "#fff2a8";
    g.fillRect(px + 20, py + 11, 3, 3);
    g.fillRect(px + 9, py + 19, 3, 3);
    g.fillRect(px + 15, py + 15, 3, 3);
  }
}

function drawHedge(g: CanvasRenderingContext2D, tx: number, ty: number) {
  const px = tx * TILE;
  const py = ty * TILE;
  g.fillStyle = "#2a5e31";
  g.fillRect(px, py, TILE, TILE);
  g.fillStyle = "#357a3c";
  for (let i = 0; i < 6; i++) {
    g.beginPath();
    g.arc(px + rand(tx, ty, i) * 32, py + rand(tx, ty, i + 9) * 32, 6, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = "#4c9a4f";
  for (let i = 0; i < 5; i++) g.fillRect(px + rand(tx, ty, i + 20) * 28, py + rand(tx, ty, i + 30) * 28, 4, 3);
  // 맵 안쪽 방향 그림자
  g.fillStyle = "rgba(0,0,0,.18)";
  if (at(tx, ty + 1) !== "X") g.fillRect(px, py + TILE - 4, TILE, 4);
}

function drawFence(g: CanvasRenderingContext2D, tx: number, ty: number) {
  const px = tx * TILE;
  const py = ty * TILE;
  const f = (x: number, y: number) => at(x, y) === "F";
  const horizontal = f(tx - 1, ty) || f(tx + 1, ty);
  const vertical = f(tx, ty - 1) || f(tx, ty + 1);
  const corner = horizontal && vertical;
  g.fillStyle = "#3a4050";
  if (horizontal) {
    g.fillRect(px, py + 8, TILE, 3);
    g.fillRect(px, py + 24, TILE, 3);
    for (let i = 3; i < TILE; i += 7) g.fillRect(px + i, py + 2, 3, 28);
    g.fillStyle = "#6d7587";
    for (let i = 3; i < TILE; i += 7) g.fillRect(px + i, py + 2, 1, 28);
  }
  g.fillStyle = "#3a4050";
  if (vertical) {
    g.fillRect(px + 8, py, 3, TILE);
    g.fillRect(px + 24, py, 3, TILE);
    for (let i = 3; i < TILE; i += 7) g.fillRect(px + 2, py + i, 28, 3);
    g.fillStyle = "#6d7587";
    for (let i = 3; i < TILE; i += 7) g.fillRect(px + 2, py + i, 28, 1);
  }
  if (corner) {
    g.fillStyle = "#8d93a3";
    g.fillRect(px + 4, py + 4, 24, 24);
    g.fillStyle = "#a9afbd";
    g.fillRect(px + 4, py + 4, 24, 6);
    g.fillStyle = "#6b7182";
    g.fillRect(px + 4, py + 24, 24, 4);
  }
}

function drawRescuePad(g: CanvasRenderingContext2D, tx: number, ty: number) {
  const px = tx * TILE;
  const py = ty * TILE;
  g.fillStyle = "#c99700";
  g.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
  g.fillStyle = "#ffd43b";
  g.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
  g.fillStyle = "#ffe680";
  g.fillRect(px + 3, py + 3, TILE - 6, 4);
}

// ------------------------------------------------------------------ 맵 전체

export function buildMapCanvas(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = WORLD_W;
  c.height = WORLD_H;
  const g = c.getContext("2d")!;

  // 1) 바닥
  for (let ty = 0; ty < MAP_H; ty++) {
    for (let tx = 0; tx < MAP_W; tx++) {
      const ch = at(tx, ty);
      if (ch === "," ) drawRoad(g, tx, ty);
      else if (ch === ":" || ch === "R") drawSlabs(g, tx, ty, PLAZA, "#cdbf9c");
      else if (ch === "J" || ch === "F") drawSlabs(g, tx, ty, "#b4b8c4", "#9a9eab");
      else if (ch === "P") drawPoliceFloor(g, tx, ty);
      else if (ch === "W") drawWater(g, tx, ty);
      else {
        drawGrass(g, tx, ty);
        if (ch === "f") drawFlowers(g, tx, ty);
      }
    }
  }

  // 2) 그림자 (오른쪽 아래로)
  g.fillStyle = "rgba(0,0,0,.2)";
  const buildings = components("#");
  for (const b of buildings) g.fillRect(b.x * TILE + 6, b.y * TILE + 8, b.w * TILE, b.h * TILE);
  for (let ty = 0; ty < MAP_H; ty++) {
    for (let tx = 0; tx < MAP_W; tx++) {
      const ch = at(tx, ty);
      if (ch === "T" || ch === "B") {
        g.beginPath();
        g.ellipse(tx * TILE + 19, ty * TILE + 27, 13, 5, 0, 0, Math.PI * 2);
        g.fill();
      }
    }
  }

  // 3) 물체
  for (let ty = 0; ty < MAP_H; ty++) {
    for (let tx = 0; tx < MAP_W; tx++) {
      const ch = at(tx, ty);
      if (ch === "X") drawHedge(g, tx, ty);
      else if (ch === "F") drawFence(g, tx, ty);
      else if (ch === "R") drawRescuePad(g, tx, ty);
      else if (ch === "B") drawBush(g, tx, ty);
    }
  }
  buildings.forEach((b, i) => drawBuilding(g, b, i));
  for (let ty = 0; ty < MAP_H; ty++) {
    for (let tx = 0; tx < MAP_W; tx++) if (at(tx, ty) === "T") drawTree(g, tx, ty);
  }

  // 4) 글씨
  g.textAlign = "center";
  g.textBaseline = "middle";
  const jail = components("J")[0];
  if (jail) {
    g.font = "bold 24px sans-serif";
    g.fillStyle = "rgba(50,55,70,.28)";
    g.fillText("감 옥", (jail.x + jail.w / 2) * TILE, (jail.y + jail.h / 2) * TILE);
  }
  g.font = "bold 13px sans-serif";
  for (const r of components("R")) {
    g.fillStyle = "#6b4d00";
    g.fillText("🔑 구출", (r.x + r.w / 2) * TILE, (r.y + r.h / 2) * TILE + 1);
  }
  for (const p of components("P")) {
    g.save();
    g.translate((p.x + p.w / 2) * TILE, (p.y + p.h / 2) * TILE);
    g.rotate(-Math.PI / 2);
    g.font = "bold 15px sans-serif";
    g.fillStyle = "rgba(255,255,255,.85)";
    g.fillText("POLICE", 0, 1);
    g.restore();
  }
  return c;
}

// ------------------------------------------------------------------ 매 프레임 효과

const PADS = (() => {
  const pads = findTiles("R");
  const groups: { x: number; y: number }[] = [];
  for (const p of pads) {
    const gr = groups.find((g) => Math.abs(g.y - p.y) < 1 && Math.abs(g.x - p.x) <= TILE * 1.5);
    if (gr) gr.x = (gr.x + p.x) / 2;
    else groups.push({ ...p });
  }
  return groups;
})();

/** 구출 발판이 반짝반짝 (갇힌 도둑이 있을 때 더 강하게) */
export function drawPadGlow(g: CanvasRenderingContext2D, time: number, active: boolean) {
  const pulse = (Math.sin(time / (active ? 180 : 400)) + 1) / 2;
  for (const p of PADS) {
    g.save();
    g.globalAlpha = active ? 0.35 + pulse * 0.4 : 0.15 + pulse * 0.15;
    g.strokeStyle = "#fff3a0";
    g.lineWidth = 3;
    const grow = pulse * (active ? 8 : 4);
    g.strokeRect(p.x - TILE - grow / 2 + 1, p.y - TILE / 2 - grow / 2 + 1, TILE * 2 + grow - 2, TILE + grow - 2);
    g.restore();
  }
}

export type Burst = { x: number; y: number; text: string; color: string; born: number };

/** 잡힘/구출 순간에 뜨는 글씨 효과 */
export function drawBursts(g: CanvasRenderingContext2D, bursts: Burst[], time: number) {
  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i];
    const t = (time - b.born) / 900;
    if (t >= 1) {
      bursts.splice(i, 1);
      continue;
    }
    g.save();
    g.globalAlpha = 1 - t;
    g.strokeStyle = b.color;
    g.lineWidth = 3;
    g.beginPath();
    g.arc(b.x, b.y, 10 + t * 30, 0, Math.PI * 2);
    g.stroke();
    g.font = "bold 16px sans-serif";
    g.textAlign = "center";
    g.lineWidth = 4;
    g.strokeStyle = "rgba(0,0,0,.6)";
    g.strokeText(b.text, b.x, b.y - 40 - t * 20);
    g.fillStyle = b.color;
    g.fillText(b.text, b.x, b.y - 40 - t * 20);
    g.restore();
  }
}

// ------------------------------------------------------------------ 캐릭터

export type DrawPlayer = {
  x: number;
  y: number;
  name: string;
  role: Role;
  jailed: boolean;
  protected: boolean;
  connected: boolean;
  isMe: boolean;
  anim: Anim;
  facing: Facing;
  animTime: number;
};

const NAME_COLORS: Record<string, string> = { police: "#2f6fe4", thief: "#e0731d", none: "#3f9a55" };

export function drawPlayer(g: CanvasRenderingContext2D, p: DrawPlayer, time: number) {
  g.save();
  let alpha = p.connected ? 1 : 0.45;
  if (p.protected) alpha *= 0.5 + 0.4 * Math.sin(time / 60);
  g.globalAlpha = alpha;

  // 발밑 그림자 (내 캐릭터는 노란 원)
  g.fillStyle = p.isMe ? "rgba(255,214,51,.55)" : "rgba(0,0,0,.25)";
  g.beginPath();
  g.ellipse(p.x, p.y + 10, 13, 5, 0, 0, Math.PI * 2);
  g.fill();

  let top = p.y - 40;
  if (spritesReady()) {
    const sheet: SheetName = p.role === "police" ? "police" : p.role === "thief" ? "thief" : "lobby";
    const { frame, flip } = pickFrame(p.anim, p.facing, p.animTime);
    g.imageSmoothingEnabled = true;
    top = drawSprite(g, sheet, frame, flip, p.x, p.y);
  } else {
    g.fillStyle = NAME_COLORS[p.role] ?? "#888";
    g.beginPath();
    g.arc(p.x, p.y, 13, 0, Math.PI * 2);
    g.fill();
  }

  // 이름표
  g.globalAlpha = Math.max(alpha, 0.65);
  g.font = "bold 11px sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  const label = p.jailed ? `🔒 ${p.name}` : p.name;
  const w = g.measureText(label).width + 10;
  const ly = top - 9;
  g.fillStyle = p.jailed ? "rgba(90,95,110,.9)" : NAME_COLORS[p.role] ?? "#555";
  roundRect(g, p.x - w / 2, ly - 7, w, 14, 7);
  g.fill();
  if (p.isMe) {
    g.strokeStyle = "#ffd633";
    g.lineWidth = 2;
    g.stroke();
  }
  g.fillStyle = "#fff";
  g.fillText(label, p.x, ly + 0.5);
  if (p.isMe) {
    g.fillStyle = "#ffd633";
    g.beginPath();
    g.moveTo(p.x - 5, ly - 14);
    g.lineTo(p.x + 5, ly - 14);
    g.lineTo(p.x, ly - 9);
    g.fill();
  }
  g.restore();
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
