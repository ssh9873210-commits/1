// 서버와 클라이언트가 함께 쓰는 게임 규칙과 충돌 판정
import { MAP_ROWS } from "./map";

export const TILE = 32;
export const MAP_W = MAP_ROWS[0].length;
export const MAP_H = MAP_ROWS.length;
export const WORLD_W = MAP_W * TILE;
export const WORLD_H = MAP_H * TILE;

export const PLAYER_RADIUS = 13;
export const THIEF_SPEED = 170; // px/초
export const POLICE_SPEED = 178; // 경찰이 아주 조금 빨라요
export const CATCH_DISTANCE = PLAYER_RADIUS * 2 + 4;
export const COUNTDOWN_SECONDS = 5; // 시작 후 경찰이 못 움직이는 시간
export const PROTECT_SECONDS = 3; // 구출된 도둑의 무적 시간
export const SEND_RATE_MS = 50; // 내 위치를 서버에 보내는 간격 (초당 20번)
export const MAX_NAME_LENGTH = 10;
export const MAX_PLAYERS = 40;

export type Role = "none" | "police" | "thief";
export type Phase = "lobby" | "countdown" | "playing" | "ended";

const SOLID = new Set(["#", "T", "F", "X", "B", "W"]);

export function tileAt(tx: number, ty: number): string {
  if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return "#";
  return MAP_ROWS[ty][tx];
}

export function isSolidTile(tx: number, ty: number): boolean {
  return SOLID.has(tileAt(tx, ty));
}

/** 원(플레이어)이 벽과 겹치는지 검사해요. */
export function collides(x: number, y: number, r = PLAYER_RADIUS): boolean {
  const x0 = Math.floor((x - r) / TILE);
  const x1 = Math.floor((x + r) / TILE);
  const y0 = Math.floor((y - r) / TILE);
  const y1 = Math.floor((y + r) / TILE);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (!isSolidTile(tx, ty)) continue;
      // 원과 사각형 사이 가장 가까운 점까지의 거리
      const cx = Math.max(tx * TILE, Math.min(x, tx * TILE + TILE));
      const cy = Math.max(ty * TILE, Math.min(y, ty * TILE + TILE));
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy < r * r) return true;
    }
  }
  return false;
}

/** 벽에 부딪히면 미끄러지듯 이동해요 (x, y 축을 따로 처리). */
export function moveWithCollision(
  x: number,
  y: number,
  dx: number,
  dy: number,
): { x: number; y: number } {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 8));
  const sx = dx / steps;
  const sy = dy / steps;
  for (let i = 0; i < steps; i++) {
    if (!collides(x + sx, y)) x += sx;
    if (!collides(x, y + sy)) y += sy;
  }
  return { x, y };
}

/** 두 점 사이 경로에 벽이 있는지 (서버 검증용) */
export function pathBlocked(x0: number, y0: number, x1: number, y1: number): boolean {
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(dist / 6));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (collides(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)) return true;
  }
  return false;
}

export function speedOf(role: Role): number {
  return role === "police" ? POLICE_SPEED : THIEF_SPEED;
}

/** 특정 글자의 칸들을 모두 찾아 칸 중심 좌표로 돌려줘요. */
export function findTiles(chars: string): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let ty = 0; ty < MAP_H; ty++) {
    for (let tx = 0; tx < MAP_W; tx++) {
      if (chars.includes(MAP_ROWS[ty][tx])) {
        out.push({ x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2 });
      }
    }
  }
  return out;
}

export function isOnTile(x: number, y: number, char: string): boolean {
  return tileAt(Math.floor(x / TILE), Math.floor(y / TILE)) === char;
}

export function formatTime(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
