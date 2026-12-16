// 브라우저 클라이언트: 접속, 내 캐릭터 이동(즉시 반응), 다른 친구들 부드럽게 그리기, 화면 UI
import { Client, type Room } from "@colyseus/sdk";
import {
  COUNTDOWN_SECONDS,
  SEND_RATE_MS,
  WORLD_H,
  WORLD_W,
  formatTime,
  moveWithCollision,
  speedOf,
  type Phase,
  type Role,
} from "../shared/game";
import { buildMapCanvas, drawBursts, drawPadGlow, drawPlayer, type Burst } from "./render";
import { loadSprites, type Anim, type Facing } from "./sprites";
import { drawJoystick, readDirection, setupInput } from "./input";

type PlayerState = {
  name: string;
  role: Role;
  x: number;
  y: number;
  jailed: boolean;
  protected: boolean;
  connected: boolean;
  catches: number;
  rescues: number;
  tp: number;
};
type GameState = {
  players: Map<string, PlayerState>;
  phase: Phase;
  timeLeft: number;
  roundSeconds: number;
  policeSetting: number;
  hostId: string;
  winner: string;
  endReason: string;
  round: number;
};

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

// ---------------------------------------------------------------- 서버 주소
function serverUrl(): string {
  // 개발 중(vite 5173 포트)에는 게임 서버 2567 포트로, 배포 후에는 같은 주소로 접속
  if (location.port === "5173") return `${location.protocol}//${location.hostname}:2567`;
  return `${location.protocol}//${location.host}`;
}

// ---------------------------------------------------------------- 입장
const nameInput = $<HTMLInputElement>("name-input");
const codeInput = $<HTMLInputElement>("code-input");
const params = new URLSearchParams(location.search);
nameInput.value = localStorage.getItem("cr-name") ?? "";
codeInput.value = params.get("code") ?? localStorage.getItem("cr-code") ?? "";

let room: Room<any, GameState> | null = null;

$("join-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = nameInput.value.trim();
  const code = codeInput.value.trim();
  if (!name || !code) return;
  localStorage.setItem("cr-name", name);
  localStorage.setItem("cr-code", code);
  const btn = $<HTMLButtonElement>("join-btn");
  btn.disabled = true;
  btn.textContent = "접속 중…";
  $("join-error").textContent = "";
  try {
    const client = new Client(serverUrl());
    room = (await client.joinOrCreate("cops", { name, code })) as Room<any, GameState>;
    startGame(room);
  } catch (err) {
    console.error(err);
    $("join-error").textContent = "접속하지 못했어요. 방이 꽉 찼거나 서버가 꺼져 있을 수 있어요.";
    btn.disabled = false;
    btn.textContent = "입장하기";
  }
});

// ---------------------------------------------------------------- 게임
const canvas = $<HTMLCanvasElement>("game");
const ctx = canvas.getContext("2d")!;
const mapCanvas = buildMapCanvas();
loadSprites().catch((err) => console.warn("스프라이트를 불러오지 못했어요", err));

// 캐릭터마다 바라보는 방향, 걷는 중인지, 감정표현 시간 등을 기억해요
type AnimState = {
  facing: Facing;
  movedAt: number;
  lastX: number;
  lastY: number;
  emoteUntil: number;
  caughtUntil: number;
  wasJailed: boolean;
};
const anims = new Map<string, AnimState>();
const bursts: Burst[] = [];

function animOf(id: string, x: number, y: number): AnimState {
  let a = anims.get(id);
  if (!a) anims.set(id, (a = { facing: "down", movedAt: 0, lastX: x, lastY: y, emoteUntil: 0, caughtUntil: 0, wasJailed: false }));
  return a;
}

function facingFrom(dx: number, dy: number, current: Facing): Facing {
  if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return current;
  if (Math.abs(dx) > Math.abs(dy)) return dx < 0 ? "left" : "right";
  return dy < 0 ? "up" : "down";
}

function currentAnim(a: AnimState, jailed: boolean, now: number): Anim {
  if (now < a.caughtUntil) return "caught";
  if (jailed) return "jailed";
  if (now < a.emoteUntil) return "emote";
  return now - a.movedAt < 140 ? "walk" : "idle";
}

const me = { x: 0, y: 0, ready: false, tp: -1, sentX: 0, sentY: 0, lastSend: 0, jailed: false };
const smooth = new Map<string, { x: number; y: number }>();

let dpr = Math.min(window.devicePixelRatio || 1, 2);
let viewW = 0;
let viewH = 0;
let zoom = 1;

function resize() {
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  canvas.width = Math.round(viewW * dpr);
  canvas.height = Math.round(viewH * dpr);
  // 작은 화면에서도 주변이 충분히 보이도록 확대/축소
  zoom = Math.max(0.6, Math.min(1.3, Math.min(viewW / 820, viewH / 560)));
}
window.addEventListener("resize", resize);

function startGame(r: Room<any, GameState>) {
  $("join-screen").classList.add("hidden");
  $("game-screen").classList.remove("hidden");
  resize();
  setupInput(canvas);
  setupUi(r);

  r.onMessage("event", (ev: { type: string; by: string; who?: string; count?: number; x?: number; y?: number }) => {
    const now = performance.now();
    if (ev.type === "catch") {
      toast(`🚨 ${ev.by} 경찰이 ${ev.who}을(를) 잡았어요!`);
      if (ev.x !== undefined && ev.y !== undefined) bursts.push({ x: ev.x, y: ev.y, text: "잡았다!", color: "#ff5a5a", born: now });
    }
    if (ev.type === "rescue") {
      toast(`🔓 ${ev.by}이(가) ${ev.count}명을 구출했어요!`, "good");
      if (ev.x !== undefined && ev.y !== undefined) bursts.push({ x: ev.x, y: ev.y, text: "구출!", color: "#ffd633", born: now });
    }
  });
  r.onMessage("emote", (ev: { id: string }) => {
    const p = r.state.players.get(ev.id);
    if (p) animOf(ev.id, p.x, p.y).emoteUntil = performance.now() + 1500;
  });
  const emote = () => r.send("emote");
  $("emote-btn").addEventListener("click", emote);
  window.addEventListener("keydown", (e) => {
    if (e.key.toLowerCase() === "e" && !(e.target instanceof HTMLInputElement)) emote();
  });
  r.onMessage("notice", (msg: { text: string }) => toast(msg.text, "big"));

  // 와이파이가 끊기면 SDK가 자동으로 다시 연결을 시도해요
  r.onDrop(() => $("conn-banner").classList.remove("hidden"));
  r.onReconnect(() => {
    $("conn-banner").classList.add("hidden");
    toast("다시 연결됐어요!", "good");
  });
  r.onLeave(() => {
    const banner = $("conn-banner");
    banner.classList.remove("hidden");
    banner.innerHTML = '연결이 끊어졌어요. <button class="btn" onclick="location.reload()">다시 접속</button>';
  });

  setInterval(() => r.ping((ms) => (ping = ms)), 2000);
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------- 매 프레임
let last = performance.now();
let ping = 0;
let frames = 0;
let fps = 60;
let fpsTimer = performance.now();
let lowFpsSeconds = 0;

function loop(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  frames++;
  if (now - fpsTimer >= 1000) {
    fps = frames;
    frames = 0;
    fpsTimer = now;
    // 기기가 느리면 자동으로 화질을 낮춰요
    lowFpsSeconds = fps < 30 ? lowFpsSeconds + 1 : 0;
    if (lowFpsSeconds >= 3 && dpr > 1) {
      dpr = 1;
      resize();
      toast("기기가 느려서 화질을 낮췄어요");
    }
    $("net-info").textContent = `핑 ${ping}ms · ${fps}fps`;
  }

  if (room) {
    update(room, dt, now);
    draw(room, now);
    updateHud(room);
  }
  requestAnimationFrame(loop);
}

function update(r: Room<any, GameState>, dt: number, now: number) {
  const state = r.state;
  const mine = state.players?.get(r.sessionId);
  if (!mine) return;

  // 서버가 내 위치를 옮겼을 때(시작, 잡힘, 구출, 이상한 이동) 그 위치로 맞춰요
  if (!me.ready || mine.tp !== me.tp) {
    me.x = mine.x;
    me.y = mine.y;
    me.tp = mine.tp;
    me.sentX = me.x;
    me.sentY = me.y;
    me.ready = true;
  }

  if (mine.jailed && !me.jailed) toast("잡혔어요! 친구가 구출 발판을 밟아 줄 때까지 기다려요", "big");
  if (!mine.jailed && me.jailed) toast("풀려났어요! 3초 동안은 잡히지 않아요", "good");
  me.jailed = mine.jailed;

  // 내 캐릭터는 서버를 기다리지 않고 바로 움직여요 (렉이 있어도 조작감 유지)
  const myAnim = animOf(r.sessionId, me.x, me.y);
  const frozen = state.phase === "countdown" && mine.role === "police";
  if (!frozen && !mine.jailed) {
    const { dx, dy } = readDirection();
    if (dx || dy) {
      const speed = speedOf(mine.role);
      const next = moveWithCollision(me.x, me.y, dx * speed * dt, dy * speed * dt);
      myAnim.facing = facingFrom(dx, dy, myAnim.facing);
      if (next.x !== me.x || next.y !== me.y) myAnim.movedAt = now;
      me.x = next.x;
      me.y = next.y;
    }
  } else if (mine.jailed) {
    // 감옥 안에서도 조금은 움직일 수 있어요
    const { dx, dy } = readDirection();
    if (dx || dy) {
      const next = moveWithCollision(me.x, me.y, dx * 80 * dt, dy * 80 * dt);
      myAnim.facing = facingFrom(dx, dy, myAnim.facing);
      me.x = next.x;
      me.y = next.y;
    }
  }

  if (now - me.lastSend >= SEND_RATE_MS && (Math.round(me.x) !== me.sentX || Math.round(me.y) !== me.sentY)) {
    me.sentX = Math.round(me.x);
    me.sentY = Math.round(me.y);
    me.lastSend = now;
    r.send("move", { x: me.sentX, y: me.sentY });
  }

  // 다른 친구들은 서버 위치를 향해 부드럽게 따라가요 (보간)
  const k = 1 - Math.exp(-dt * 14);
  for (const [id, p] of state.players) {
    if (id === r.sessionId) continue;
    let s = smooth.get(id);
    if (!s) smooth.set(id, (s = { x: p.x, y: p.y }));
    const a = animOf(id, p.x, p.y);
    const mdx = p.x - a.lastX;
    const mdy = p.y - a.lastY;
    if (mdx || mdy) {
      if (Math.hypot(mdx, mdy) < 60) {
        a.facing = facingFrom(mdx, mdy, a.facing);
        a.movedAt = now;
      }
      a.lastX = p.x;
      a.lastY = p.y;
    }
    if (Math.hypot(p.x - s.x, p.y - s.y) > 160) {
      s.x = p.x; // 순간이동(감옥, 구출)은 바로 옮겨요
      s.y = p.y;
    } else {
      s.x += (p.x - s.x) * k;
      s.y += (p.y - s.y) * k;
    }
  }
  for (const id of smooth.keys()) if (!state.players.has(id)) smooth.delete(id);
  for (const id of anims.keys()) if (!state.players.has(id)) anims.delete(id);

  // 잡힌 순간 잠깐 놀란 모습
  for (const [id, p] of state.players) {
    const a = animOf(id, p.x, p.y);
    if (p.jailed && !a.wasJailed) a.caughtUntil = now + 700;
    a.wasJailed = p.jailed;
  }
}

function draw(r: Room<any, GameState>, now: number) {
  const state = r.state;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = false;

  // 카메라: 내 캐릭터 중심, 맵 밖은 보이지 않게
  const vw = viewW / zoom;
  const vh = viewH / zoom;
  const camX = vw >= WORLD_W ? (WORLD_W - vw) / 2 : Math.max(0, Math.min(WORLD_W - vw, me.x - vw / 2));
  // 위쪽은 상단 정보창에 가려지지 않도록 여백을 조금 더 줘요
  const topPad = 64 / zoom;
  const camY = vh >= WORLD_H ? (WORLD_H - vh) / 2 : Math.max(-topPad, Math.min(WORLD_H - vh, me.y - vh / 2));

  ctx.fillStyle = "#2b3150";
  ctx.fillRect(0, 0, viewW, viewH);
  ctx.save();
  ctx.scale(zoom, zoom);
  ctx.translate(-camX, -camY);
  ctx.drawImage(mapCanvas, 0, 0);
  let anyJailed = false;
  for (const p of state.players?.values() ?? []) if (p.jailed) anyJailed = true;
  drawPadGlow(ctx, now, anyJailed && state.phase === "playing");

  const inGame = state.phase !== "lobby";
  const list: Parameters<typeof drawPlayer>[1][] = [];
  for (const [id, p] of state.players ?? []) {
    const isMe = id === r.sessionId;
    // 게임 중에 들어온 관전자는 다른 사람에게 안 보여요
    if (inGame && p.role === "none" && !isMe) continue;
    const pos = isMe ? me : smooth.get(id) ?? p;
    if (pos.x < camX - 60 || pos.x > camX + vw + 60 || pos.y < camY - 60 || pos.y > camY + vh + 60) continue;
    const a = animOf(id, p.x, p.y);
    list.push({
      x: pos.x, y: pos.y, name: p.name, role: p.role, jailed: p.jailed, protected: p.protected, connected: p.connected, isMe,
      anim: currentAnim(a, p.jailed, now), facing: a.facing, animTime: now / 1000,
    });
  }
  list.sort((a, b) => a.y - b.y);
  for (const p of list) drawPlayer(ctx, p, now);
  drawBursts(ctx, bursts, now);
  ctx.restore();

  drawJoystick(ctx);
}

// ---------------------------------------------------------------- 화면 UI
function setupUi(r: Room<any, GameState>) {
  const policeSelect = $<HTMLSelectElement>("police-select");
  policeSelect.innerHTML =
    '<option value="0">자동 (약 1/4)</option>' +
    Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}">${i + 1}명</option>`).join("");
  policeSelect.addEventListener("change", () => r.send("settings", { police: Number(policeSelect.value) }));
  $<HTMLSelectElement>("time-select").addEventListener("change", (e) =>
    r.send("settings", { seconds: Number((e.target as HTMLSelectElement).value) }),
  );
  $("start-btn").addEventListener("click", () => r.send("start"));
  $("again-btn").addEventListener("click", () => r.send("start"));
  $("lobby-btn").addEventListener("click", () => r.send("toLobby"));
}

let lastUiKey = "";
function updateHud(r: Room<any, GameState>) {
  const state = r.state;
  const mine = state.players?.get(r.sessionId);
  if (!mine) return;
  const isHost = state.hostId === r.sessionId;

  let police = 0;
  let thieves = 0;
  let jailed = 0;
  for (const p of state.players.values()) {
    if (p.role === "police") police++;
    if (p.role === "thief") {
      thieves++;
      if (p.jailed) jailed++;
    }
  }

  // 역할 배지
  const badge = $("role-badge");
  const roleText = mine.role === "police" ? "경찰" : mine.role === "thief" ? (mine.jailed ? "감옥" : "도둑") : state.phase === "lobby" ? "대기" : "관전";
  badge.textContent = roleText;
  badge.className = `badge ${mine.jailed ? "jailed" : mine.role}`;

  const timer = $("timer");
  if (state.phase === "playing") {
    timer.textContent = formatTime(state.timeLeft);
    timer.classList.toggle("urgent", state.timeLeft <= 30);
  } else {
    timer.textContent = state.phase === "lobby" ? "대기실" : state.phase === "countdown" ? "준비" : "끝";
    timer.classList.remove("urgent");
  }
  $("counts").textContent =
    state.phase === "lobby" ? `${state.players.size}명 접속` : `👮 ${police}  🏃 ${thieves - jailed}/${thieves}  🔒 ${jailed}`;

  // 가운데 큰 글씨
  const center = $("center-msg");
  if (state.phase === "countdown") {
    center.classList.remove("hidden");
    const sub = mine.role === "police" ? "도둑들이 숨는 중… 잠시 후 출발!" : mine.role === "thief" ? "경찰이 출발하기 전에 도망가세요!" : "다음 판부터 참여할 수 있어요";
    center.innerHTML = `${state.timeLeft || COUNTDOWN_SECONDS}<small>${sub}</small>`;
  } else {
    center.classList.add("hidden");
  }

  // 대기실 / 결과 패널은 내용이 바뀔 때만 다시 그려요
  const names = [...state.players.entries()].map(([id, p]) => `${id}:${p.name}:${p.connected}`).join(",");
  const key = [state.phase, isHost, names, state.winner, state.policeSetting, state.roundSeconds, state.round].join("|");
  if (key === lastUiKey) return;
  lastUiKey = key;

  $("lobby-panel").classList.toggle("hidden", state.phase !== "lobby");
  $("host-controls").classList.toggle("hidden", !isHost);
  $("lobby-wait").classList.toggle("hidden", isHost);
  $("lobby-count").textContent = `${state.players.size}명`;
  $<HTMLSelectElement>("police-select").value = String(state.policeSetting);
  $<HTMLSelectElement>("time-select").value = String(state.roundSeconds);
  const ul = $("player-list");
  ul.innerHTML = "";
  for (const [id, p] of state.players) {
    const li = document.createElement("li");
    li.textContent = (id === state.hostId ? "👑 " : "") + p.name;
    if (id === r.sessionId) li.classList.add("me");
    if (!p.connected) li.classList.add("off");
    ul.appendChild(li);
  }

  const result = $("result-panel");
  result.classList.toggle("hidden", state.phase !== "ended");
  if (state.phase === "ended") {
    const won = state.winner === mine.role;
    $("result-title").textContent = `${state.winner === "police" ? "👮 경찰" : "🏃 도둑"} 승리!` + (mine.role !== "none" ? (won ? " 🎉" : "") : "");
    $("result-reason").textContent = state.endReason;
    const all = [...state.players.values()];
    const topCop = all.filter((p) => p.role === "police").sort((a, b) => b.catches - a.catches)[0];
    const topThief = all.filter((p) => p.role === "thief").sort((a, b) => b.rescues - a.rescues)[0];
    const stats: string[] = [];
    if (topCop?.catches) stats.push(`<div class="stat">🚨 최고의 경찰: <b></b> (${topCop.catches}명 체포)</div>`);
    if (topThief?.rescues) stats.push(`<div class="stat">🔓 최고의 구출왕: <b></b> (${topThief.rescues}번 구출)</div>`);
    const box = $("result-stats");
    box.innerHTML = stats.join("");
    // 이름은 textContent로 넣어서 안전하게 표시
    const bolds = box.querySelectorAll("b");
    let i = 0;
    if (topCop?.catches) bolds[i++].textContent = topCop.name;
    if (topThief?.rescues) bolds[i++].textContent = topThief.name;
    $("result-host").classList.toggle("hidden", !isHost);
    $("result-wait").classList.toggle("hidden", isHost);
  }
}

// ---------------------------------------------------------------- 알림
function toast(text: string, kind: "big" | "good" | "" = "") {
  const el = document.createElement("div");
  el.className = `toast ${kind}`;
  el.textContent = text;
  const box = $("toasts");
  box.appendChild(el);
  while (box.children.length > 4) box.firstChild?.remove();
  setTimeout(() => el.remove(), 3300);
}
