// 캐릭터 스프라이트시트 (48x64 칸, 가로 7칸 x 세로 6줄)
//
// 프레임 번호 = 줄 * 7 + 칸 (왼쪽 위부터 0번)
//   0~4   아래로 걷기      5~9   왼쪽으로 걷기
//   10~14 오른쪽으로 걷기  15~19 위로 걷기
//   20~27 정면 대기 동작   32 오른쪽 보고 서기   33 뒤돌아 서기
//   35~37 경례/손짓 (감정표현)
//   38    놀람 (잡힌 순간)  39~40 풀이 죽은 모습 (감옥 안)
import { PLAYER_RADIUS } from "../shared/game";

export const CELL_W = 48;
export const CELL_H = 64;
const COLS = 7;
const FRAMES = 42;

export type Facing = "down" | "left" | "right" | "up";
export type Anim = "walk" | "idle" | "emote" | "caught" | "jailed";

const WALK_START: Record<Facing, number> = { down: 0, left: 5, right: 10, up: 15 };
const IDLE_DOWN = [20, 21, 22, 23, 24, 25, 26, 27];
const EMOTE = [35, 36, 37, 36];
const JAILED = [39, 39, 40, 40];

/** 화면에 그릴 크기 (원본 64px 높이 → 약 50px) */
export const SPRITE_SCALE = 0.78;
/** 발끝이 충돌 원 중심보다 얼마나 아래에 오는지 */
const FEET_OFFSET = PLAYER_RADIUS * 0.75;

type Sheet = {
  image: HTMLCanvasElement;
  /** 프레임마다 기준점(머리 중심 x, 발끝 y). 프레임마다 그림 위치가 조금씩 달라서 흔들림을 없애려고 계산해요. */
  anchors: { x: number; y: number }[];
};

export type SheetName = "police" | "thief" | "lobby";
const sheets = new Map<SheetName, Sheet>();

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function analyze(canvas: HTMLCanvasElement): Sheet {
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  const data = g.getImageData(0, 0, canvas.width, canvas.height).data;
  const anchors: { x: number; y: number }[] = [];
  for (let i = 0; i < FRAMES; i++) {
    const ox = (i % COLS) * CELL_W;
    const oy = Math.floor(i / COLS) * CELL_H;
    let top = CELL_H;
    let bottom = 0;
    for (let y = 0; y < CELL_H; y++) {
      for (let x = 0; x < CELL_W; x++) {
        if (data[((oy + y) * canvas.width + ox + x) * 4 + 3] > 40) {
          if (y < top) top = y;
          if (y > bottom) bottom = y;
        }
      }
    }
    // 머리(윗부분 35%)의 가로 중심: 팔·소품이 움직여도 몸 위치는 그대로 보여요
    const headEnd = top + (bottom - top) * 0.35;
    let sum = 0;
    let count = 0;
    for (let y = top; y <= headEnd; y++) {
      for (let x = 0; x < CELL_W; x++) {
        if (data[((oy + y) * canvas.width + ox + x) * 4 + 3] > 40) {
          sum += x;
          count++;
        }
      }
    }
    anchors.push({ x: count ? sum / count : CELL_W / 2, y: bottom + 1 });
  }
  return { image: canvas, anchors };
}

function toCanvas(img: HTMLImageElement): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  c.getContext("2d")!.drawImage(img, 0, 0);
  return c;
}

/** 경찰 옷의 파란색을 초록색으로 바꾼 '대기실 옷' */
function makeLobbyVariant(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = src.width;
  c.height = src.height;
  const g = c.getContext("2d")!;
  g.drawImage(src, 0, 0);
  const img = g.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i];
    const gr = d[i + 1];
    const b = d[i + 2];
    if (b > r + 15 && b > gr) {
      // 파랑 → 초록 (밝기는 유지)
      d[i] = r * 0.7;
      d[i + 1] = b * 0.95;
      d[i + 2] = gr * 0.6;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

export async function loadSprites(): Promise<void> {
  const [police, thief] = await Promise.all([loadImage("sprites/police.png"), loadImage("sprites/thief.png")]);
  const policeCanvas = toCanvas(police);
  const policeSheet = analyze(policeCanvas);
  sheets.set("police", policeSheet);
  sheets.set("thief", analyze(toCanvas(thief)));
  sheets.set("lobby", { image: makeLobbyVariant(policeCanvas), anchors: policeSheet.anchors });
}

export function spritesReady(): boolean {
  return sheets.size === 3;
}

/** 상태에 맞는 프레임 번호와 좌우 뒤집기 여부 */
export function pickFrame(anim: Anim, facing: Facing, t: number): { frame: number; flip: boolean } {
  switch (anim) {
    case "walk":
      return { frame: WALK_START[facing] + (Math.floor(t * 10) % 5), flip: false };
    case "emote":
      return { frame: EMOTE[Math.floor(t * 6) % EMOTE.length], flip: false };
    case "caught":
      return { frame: 38, flip: false };
    case "jailed":
      return { frame: JAILED[Math.floor(t * 1.2) % JAILED.length], flip: false };
    case "idle":
    default:
      if (facing === "up") return { frame: 33, flip: false };
      if (facing === "right") return { frame: 32, flip: false };
      if (facing === "left") return { frame: 32, flip: true };
      return { frame: IDLE_DOWN[Math.floor(t * 5) % IDLE_DOWN.length], flip: false };
  }
}

/** (x, y) = 충돌 원 중심. 발이 그 약간 아래에 닿도록 그려요. 머리 꼭대기 y를 돌려줘요. */
export function drawSprite(
  g: CanvasRenderingContext2D,
  sheet: SheetName,
  frame: number,
  flip: boolean,
  x: number,
  y: number,
): number {
  const s = sheets.get(sheet);
  if (!s) return y - 40;
  const a = s.anchors[frame];
  const sx = (frame % COLS) * CELL_W;
  const sy = Math.floor(frame / COLS) * CELL_H;
  const feetY = y + FEET_OFFSET;
  g.save();
  g.translate(x, feetY);
  if (flip) g.scale(-1, 1);
  g.scale(SPRITE_SCALE, SPRITE_SCALE);
  g.drawImage(s.image, sx, sy, CELL_W, CELL_H, -a.x, -a.y, CELL_W, CELL_H);
  g.restore();
  return feetY - (a.y - 14) * SPRITE_SCALE;
}
