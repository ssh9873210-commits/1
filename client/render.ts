// 2D 그리기: 맵은 처음에 한 번만 그려 두고(오프스크린 캔버스), 매 프레임 필요한 부분만 복사해요.
import { MAP_ROWS } from "../shared/map";
import { MAP_H, MAP_W, PLAYER_RADIUS, TILE, WORLD_H, WORLD_W, type Role } from "../shared/game";

const COLORS = {
  grass: "#86c95f",
  grass2: "#7dbf57",
  road: "#e7d6a8",
  road2: "#dfcc99",
  roof: "#c0634f",
  roofTop: "#d77a62",
  roofEdge: "#8f4334",
  jail: "#c9ccd6",
  fence: "#5d6475",
  pad: "#ffd43b",
  police: "#2f6fe4",
  policeFloor: "#a9c4f5",
  thief: "#f0812a",
  lobby: "#3fae5a",
};

export function buildMapCanvas(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = WORLD_W;
  c.height = WORLD_H;
  const g = c.getContext("2d")!;

  const at = (x: number, y: number) =>
    x < 0 || y < 0 || x >= MAP_W || y >= MAP_H ? "#" : MAP_ROWS[y][x];

  for (let ty = 0; ty < MAP_H; ty++) {
    for (let tx = 0; tx < MAP_W; tx++) {
      const ch = at(tx, ty);
      const px = tx * TILE;
      const py = ty * TILE;
      const checker = (tx + ty) % 2 === 0;

      // 바닥
      let floor = checker ? COLORS.grass : COLORS.grass2;
      if (ch === "," || ch === "P" || ch === "R") floor = checker ? COLORS.road : COLORS.road2;
      if (ch === "J" || ch === "F") floor = COLORS.jail;
      if (ch === "P") floor = COLORS.policeFloor;
      g.fillStyle = floor;
      g.fillRect(px, py, TILE, TILE);

      if (ch === "#") {
        // 건물: 지붕 + 아래쪽 벽면으로 입체감
        g.fillStyle = COLORS.roofEdge;
        g.fillRect(px, py, TILE, TILE);
        g.fillStyle = COLORS.roof;
        g.fillRect(px, py, TILE, TILE - (at(tx, ty + 1) === "#" ? 0 : 8));
        g.fillStyle = COLORS.roofTop;
        if (at(tx, ty - 1) !== "#") g.fillRect(px, py, TILE, 4);
      } else if (ch === "T") {
        g.fillStyle = "#6b4a2b";
        g.fillRect(px + 13, py + 18, 6, 12);
        g.fillStyle = "#2f7d3a";
        g.beginPath();
        g.arc(px + 16, py + 14, 12, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#3e9a4a";
        g.beginPath();
        g.arc(px + 13, py + 11, 6, 0, Math.PI * 2);
        g.fill();
      } else if (ch === "F") {
        g.fillStyle = COLORS.fence;
        const horizontal = at(tx - 1, ty) === "F" || at(tx + 1, ty) === "F";
        const vertical = at(tx, ty - 1) === "F" || at(tx, ty + 1) === "F";
        if (horizontal) {
          g.fillRect(px, py + 6, TILE, 4);
          g.fillRect(px, py + 22, TILE, 4);
          for (let i = 2; i < TILE; i += 8) g.fillRect(px + i, py + 2, 3, 28);
        }
        if (vertical) {
          g.fillRect(px + 6, py, 4, TILE);
          g.fillRect(px + 22, py, 4, TILE);
          for (let i = 2; i < TILE; i += 8) g.fillRect(px + 2, py + i, 28, 3);
        }
      } else if (ch === "R") {
        g.fillStyle = COLORS.pad;
        g.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
        g.strokeStyle = "#e0a800";
        g.lineWidth = 3;
        g.strokeRect(px + 3.5, py + 3.5, TILE - 7, TILE - 7);
      }
    }
  }

  // 글씨 표시
  g.font = "bold 14px sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  const label = (text: string, x: number, y: number, color = "#3a2a00") => {
    g.fillStyle = color;
    g.fillText(text, x, y);
  };
  const pads = findCenters("R");
  for (const group of groupAdjacent(pads)) {
    label("구출", group.x, group.y);
  }
  const jail = findCenters("J");
  if (jail.length) {
    const cx = jail.reduce((s, p) => s + p.x, 0) / jail.length;
    const cy = jail.reduce((s, p) => s + p.y, 0) / jail.length;
    g.font = "bold 22px sans-serif";
    label("감 옥", cx, cy, "rgba(60,64,80,.35)");
  }
  return c;
}

function findCenters(ch: string) {
  const out: { x: number; y: number }[] = [];
  MAP_ROWS.forEach((row, ty) =>
    [...row].forEach((c, tx) => {
      if (c === ch) out.push({ x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2 });
    }),
  );
  return out;
}

function groupAdjacent(points: { x: number; y: number }[]) {
  const groups: { x: number; y: number; n: number }[] = [];
  for (const p of points) {
    const g = groups.find((g) => Math.abs(g.y - p.y) < 1 && Math.abs(g.x / g.n - p.x) <= TILE * 1.5);
    if (g) {
      g.x += p.x;
      g.n++;
    } else groups.push({ x: p.x, y: p.y, n: 1 });
  }
  return groups.map((g) => ({ x: g.x / g.n, y: g.y }));
}

export type DrawPlayer = {
  x: number;
  y: number;
  name: string;
  role: Role;
  jailed: boolean;
  protected: boolean;
  connected: boolean;
  isMe: boolean;
};

export function drawPlayer(g: CanvasRenderingContext2D, p: DrawPlayer, time: number) {
  const r = PLAYER_RADIUS;
  g.save();
  g.translate(p.x, p.y);

  let alpha = p.connected ? 1 : 0.4;
  if (p.protected) alpha *= 0.45 + 0.35 * Math.sin(time / 70);
  g.globalAlpha = alpha;

  // 그림자
  g.fillStyle = "rgba(0,0,0,.22)";
  g.beginPath();
  g.ellipse(0, r - 2, r * 0.9, 4, 0, 0, Math.PI * 2);
  g.fill();

  if (p.isMe) {
    g.strokeStyle = "#fff";
    g.lineWidth = 3;
    g.beginPath();
    g.arc(0, 0, r + 4, 0, Math.PI * 2);
    g.stroke();
  }

  // 몸
  const body = p.jailed ? "#9a9fae" : p.role === "police" ? COLORS.police : p.role === "thief" ? COLORS.thief : COLORS.lobby;
  g.fillStyle = body;
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = "rgba(0,0,0,.35)";
  g.lineWidth = 2;
  g.stroke();

  if (p.role === "police") {
    // 경찰 모자 + 배지
    g.fillStyle = "#16306b";
    g.beginPath();
    g.arc(0, -3, r - 1, Math.PI, 0);
    g.fill();
    g.fillRect(-r + 1, -4, (r - 1) * 2, 3);
    g.fillStyle = "#ffd43b";
    g.beginPath();
    g.arc(0, -8, 3, 0, Math.PI * 2);
    g.fill();
  } else if (p.role === "thief") {
    // 도둑 눈가리개
    g.fillStyle = "#222";
    g.fillRect(-r + 1, -5, (r - 1) * 2, 6);
    g.fillStyle = "#fff";
    g.fillRect(-6, -3, 4, 2);
    g.fillRect(2, -3, 4, 2);
  } else {
    // 대기 중: 눈만
    g.fillStyle = "#1f2333";
    g.fillRect(-5, -4, 3, 4);
    g.fillRect(2, -4, 3, 4);
  }

  // 이름
  g.globalAlpha = Math.max(alpha, 0.6);
  g.font = "bold 12px sans-serif";
  g.textAlign = "center";
  g.textBaseline = "bottom";
  g.lineWidth = 3;
  g.strokeStyle = "rgba(0,0,0,.65)";
  const label = p.isMe ? `▼ ${p.name}` : p.name;
  g.strokeText(label, 0, -r - 5);
  g.fillStyle = p.isMe ? "#ffe066" : "#fff";
  g.fillText(label, 0, -r - 5);
  g.restore();
}
