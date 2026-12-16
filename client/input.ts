// 키보드(방향키/WASD)와 터치 조이스틱 입력
export type Joystick = { active: boolean; baseX: number; baseY: number; x: number; y: number };

const keys = new Set<string>();
export const joystick: Joystick = { active: false, baseX: 0, baseY: 0, x: 0, y: 0 };
const JOY_RADIUS = 50;
let joyPointer: number | null = null;

export function setupInput(canvas: HTMLCanvasElement) {
  window.addEventListener("keydown", (e) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    keys.add(e.key.toLowerCase());
    if (e.key.startsWith("Arrow") || e.key === " ") e.preventDefault();
  });
  window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener("blur", () => keys.clear());

  // 화면 어디든 누른 곳이 조이스틱 중심이 돼요 (태블릿/폰)
  canvas.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" || joyPointer !== null) return;
    joyPointer = e.pointerId;
    canvas.setPointerCapture(e.pointerId);
    Object.assign(joystick, { active: true, baseX: e.clientX, baseY: e.clientY, x: e.clientX, y: e.clientY });
  });
  canvas.addEventListener("pointermove", (e) => {
    if (e.pointerId !== joyPointer) return;
    joystick.x = e.clientX;
    joystick.y = e.clientY;
  });
  const end = (e: PointerEvent) => {
    if (e.pointerId !== joyPointer) return;
    joyPointer = null;
    joystick.active = false;
  };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
}

/** 이동 방향 (길이 0~1) */
export function readDirection(): { dx: number; dy: number } {
  if (joystick.active) {
    let dx = joystick.x - joystick.baseX;
    let dy = joystick.y - joystick.baseY;
    const len = Math.hypot(dx, dy);
    if (len < 8) return { dx: 0, dy: 0 };
    const k = Math.min(1, len / JOY_RADIUS) / len;
    return { dx: dx * k, dy: dy * k };
  }
  let dx = 0;
  let dy = 0;
  if (keys.has("arrowleft") || keys.has("a")) dx -= 1;
  if (keys.has("arrowright") || keys.has("d")) dx += 1;
  if (keys.has("arrowup") || keys.has("w")) dy -= 1;
  if (keys.has("arrowdown") || keys.has("s")) dy += 1;
  const len = Math.hypot(dx, dy);
  return len ? { dx: dx / len, dy: dy / len } : { dx: 0, dy: 0 };
}

export function drawJoystick(ctx: CanvasRenderingContext2D) {
  if (!joystick.active) return;
  let dx = joystick.x - joystick.baseX;
  let dy = joystick.y - joystick.baseY;
  const len = Math.hypot(dx, dy);
  if (len > JOY_RADIUS) {
    dx = (dx / len) * JOY_RADIUS;
    dy = (dy / len) * JOY_RADIUS;
  }
  ctx.save();
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = "#000";
  ctx.beginPath();
  ctx.arc(joystick.baseX, joystick.baseY, JOY_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.8;
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(joystick.baseX + dx, joystick.baseY + dy, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
