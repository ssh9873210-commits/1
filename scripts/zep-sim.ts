// ZEP 없이 zep-dist/main.js를 시험하는 모의 실행기: npm run zep:build && npm run zep:test
// ZEP의 App/Map/플레이어를 흉내 내서 선생님 1명 + 학생 32명이 한 판을 진행해요.
// (진짜 ZEP의 움직임/충돌과 똑같지는 않아요. 규칙과 흐름이 맞는지 확인하는 용도예요.)
import { readFileSync } from "node:fs";
import { MAP_ROWS } from "../shared/map";

const SOLID = "#TFXBW";
const solid = (x: number, y: number) => y < 0 || y >= MAP_ROWS.length || x < 0 || x >= MAP_ROWS[0].length || SOLID.includes(MAP_ROWS[y][x]);

type Cb = (...args: any[]) => void;
const hooks: Record<string, Cb[]> = {};
const ev = (name: string) => ({ Add: (cb: Cb) => (hooks[name] ??= []).push(cb) });
const fire = (name: string, ...args: any[]) => (hooks[name] ?? []).forEach((cb) => cb(...args));
const keyHooks: Record<number, Cb[]> = {};

let now = 0;
const timers: { at: number; cb: Cb }[] = [];
const log: string[] = [];
const hudMessages: any[] = [];
let tileEffects = 0;

class Player {
  tag: any = undefined;
  moveSpeed = 80;
  sprite: any = null;
  title: string | null = null;
  titleColor = 0;
  hidden = false;
  constructor(public id: string, public name: string, public role: number, public tileX: number, public tileY: number) {}
  sendUpdated() {}
  spawnAt(x: number, y: number) {
    this.tileX = x;
    this.tileY = y;
  }
  showCenterLabel(t: string) {
    log.push(`[${this.name}] ${t}`);
  }
  sendMessage(t: string) {
    log.push(`[${this.name}에게] ${t}`);
  }
  showWidget() {
    return { sendMessage: (m: any) => hudMessages.push(m), destroy: () => true };
  }
}

const players: Player[] = [];
const App = {
  get players() {
    return players;
  },
  get playerCount() {
    return players.length;
  },
  onInit: ev("init"),
  onStart: ev("start"),
  onUpdate: ev("update"),
  onJoinPlayer: ev("join"),
  onLeavePlayer: ev("leave"),
  onSay: ev("say"),
  onPlayerTouched: ev("touch"),
  addOnKeyDown: (code: number, cb: Cb) => (keyHooks[code] ??= []).push(cb),
  loadSpritesheet: (file: string, w: number, h: number, anims: any) => ({ file, w, h, anims }),
  showCenterLabel: (t: string) => log.push(`[전체] ${t}`),
  sayToAll: (t: string) => log.push(`[채팅] ${t}`),
  runLater: (cb: Cb, sec: number) => timers.push({ at: now + sec, cb }),
};
const MapMock = {
  width: MAP_ROWS[0].length,
  height: MAP_ROWS.length,
  putTileEffect: (_x: number, _y: number, type: number) => {
    if (type === 1) tileEffects++;
  },
};

const code = readFileSync("zep-dist/main.js", "utf8");
new Function("App", "Map", code)(App, MapMock);

function assert(cond: unknown, msg: string) {
  if (!cond) {
    console.error("❌ 실패:", msg);
    process.exit(1);
  }
  console.log("✅", msg);
}

// ------------------------------------------------------------------ 시작
fire("init");
const solidCount = MAP_ROWS.join("").split("").filter((c) => SOLID.includes(c)).length;
assert(tileEffects === solidCount, `통과 불가 타일 자동 설치 (${tileEffects}칸)`);
fire("start");

const plaza: { x: number; y: number }[] = [];
MAP_ROWS.forEach((row, y) => [...row].forEach((c, x) => c === ":" && plaza.push({ x, y })));
const join = (p: Player) => {
  players.push(p);
  fire("join", p);
};
const teacher = new Player("t", "선생님", 3001, plaza[0].x, plaza[0].y);
join(teacher);
for (let i = 0; i < 32; i++) {
  const s = plaza[(i * 7) % plaza.length];
  join(new Player(`s${i}`, `학생${i + 1}`, 0, s.x, s.y));
}
assert(players.every((p) => p.tag?.role === "none"), "입장하면 대기 상태");

fire("say", players[3], "!시작");
assert(players.every((p) => p.tag.role === "none"), "학생은 !시작 명령을 쓸 수 없음");

fire("say", teacher, "!관전");
fire("say", teacher, "!시작 1");
const cops = players.filter((p) => p.tag.role === "police");
const thieves = players.filter((p) => p.tag.role === "thief");
assert(teacher.tag.role === "none" && teacher.hidden, "관전하는 선생님은 역할 없음 + 다른 사람에게 안 보임");
assert(cops.length === 8 && thieves.length === 24, `역할 배정: 경찰 ${cops.length}명, 도둑 ${thieves.length}명`);
assert(cops.every((p) => MAP_ROWS[p.tileY][p.tileX] === "P"), "경찰은 POLICE 칸에서 출발");
assert(cops.every((p) => p.moveSpeed === 0), "준비 시간 동안 경찰은 멈춤");
assert(cops.every((p) => p.sprite?.file === "police.png") && thieves.every((p) => p.sprite?.file === "thief.png"), "경찰/도둑 스프라이트 적용");

// 늦게 들어온 학생
const late = new Player("late", "지각생", 0, plaza[5].x, plaza[5].y);
join(late);
assert(late.tag.role === "none" && late.hidden, "게임 중에 들어온 학생은 관전 (안 보임)");

// ------------------------------------------------------------------ 한 판 진행
let catches = 0;
let rescues = 0;
let protectedSeen = false;
let copsChecked = false;
let padTested = false;
const pads: { x: number; y: number }[] = [];
MAP_ROWS.forEach((row, y) => [...row].forEach((c, x) => c === "R" && pads.push({ x, y })));

function step(p: Player, tx: number, ty: number) {
  // 목표 쪽으로 한 칸 (막히면 옆으로)
  const options = [
    [Math.sign(tx - p.tileX), 0],
    [0, Math.sign(ty - p.tileY)],
    [Math.random() < 0.5 ? 1 : -1, 0],
    [0, Math.random() < 0.5 ? 1 : -1],
  ].filter(([dx, dy]) => dx || dy);
  for (const [dx, dy] of options) {
    const nx = p.tileX + dx;
    const ny = p.tileY + dy;
    if (solid(nx, ny)) continue;
    const blocker = players.find((o) => o !== p && !o.hidden && o.tileX === nx && o.tileY === ny);
    if (blocker) {
      fire("touch", p, blocker, nx, ny); // ZEP처럼 부딪히면 터치 이벤트
      return;
    }
    p.tileX = nx;
    p.tileY = ny;
    return;
  }
}

const dt = 0.02;
let moveClock = 0;
for (let i = 0; i < 80 / dt; i++) {
  now += dt;
  for (let k = timers.length - 1; k >= 0; k--) {
    if (timers[k].at <= now) {
      const t = timers.splice(k, 1)[0];
      t.cb();
    }
  }
  fire("update", dt);
  // 구출 규칙 시험: 갇힌 도둑이 생기면 자유로운 도둑 한 명을 구출 발판에 세워요
  if (!padTested) {
    const jailedNow = players.filter((o) => o.tag.jailed);
    const runner = players.find((o) => o.tag.role === "thief" && !o.tag.jailed && !o.title?.includes("무적"));
    if (jailedNow.length >= 2 && runner) {
      padTested = true;
      runner.tileX = pads[0].x;
      runner.tileY = pads[0].y;
    }
  }
  if (players.some((p) => p.title === "⭐ 무적")) protectedSeen = true;

  moveClock += dt;
  if (moveClock >= 0.25) {
    moveClock = 0;
    for (const p of players) {
      if (p.moveSpeed === 0 || p.tag.role === "none") continue;
      if (p.tag.role === "police") {
        const free = players.filter((o) => o.tag.role === "thief" && !o.tag.jailed);
        free.sort((a, b) => Math.abs(a.tileX - p.tileX) + Math.abs(a.tileY - p.tileY) - (Math.abs(b.tileX - p.tileX) + Math.abs(b.tileY - p.tileY)));
        if (free[0]) step(p, free[0].tileX, free[0].tileY);
      } else if (p.tag.jailed) {
        step(p, p.tileX + (Math.random() < 0.5 ? 1 : -1), p.tileY);
      } else {
        const goPad = Math.random() < 0.3;
        const pad = pads[Number(p.id.slice(1)) % pads.length];
        step(p, goPad ? pad.x : p.tileX + Math.round(Math.random() * 6 - 3), goPad ? pad.y : p.tileY + Math.round(Math.random() * 6 - 3));
      }
    }
  }
  // 감옥에 갇힌 도둑은 감옥 밖으로 나가지 않아야 해요
  for (const p of players) {
    if (p.tag.jailed && MAP_ROWS[p.tileY][p.tileX] !== "J") {
      console.error("❌ 감옥 밖에 있는 갇힌 도둑:", p.name, p.tileX, p.tileY);
      process.exit(1);
    }
  }
  if (!copsChecked && now > 5.3) {
    copsChecked = true;
    assert(cops.every((p) => p.moveSpeed === 85), "준비 시간이 끝나면 경찰 출발");
  }
  if (process.env.DEBUG && Math.abs(now % 5) < dt) {
    console.log(now.toFixed(1), cops.map((c) => `${c.tileX},${c.tileY}`).join(" "), "| free", players.filter((o) => o.tag.role === "thief" && !o.tag.jailed).length);
  }
}

catches = log.filter((l) => l.startsWith("[채팅]") && l.includes("잡았어요")).length;
rescues = log.filter((l) => l.startsWith("[채팅]") && l.includes("구출했어요")).length;
assert(catches > 0, `터치로 체포 (${catches}번)`);
assert(rescues > 0, `구출 발판으로 구출 (${rescues}번)`);
assert(protectedSeen, "구출된 도둑에게 무적 표시");
assert(log.some((l) => l.includes("승리")), `라운드 종료와 결과 발표: ${log.find((l) => l.startsWith("[채팅]") && l.includes("승리"))}`);
assert(hudMessages.length > 0 && hudMessages.at(-1).role !== undefined, `상단 정보창 갱신 (바뀔 때만 ${hudMessages.length}번 전송)`);

// 결과 발표 8초 뒤 대기실로
for (let i = 0; i < 10 / dt; i++) {
  now += dt;
  for (let k = timers.length - 1; k >= 0; k--) if (timers[k].at <= now) timers.splice(k, 1)[0].cb();
  fire("update", dt);
}
assert(players.every((p) => p.tag.role === "none" && p.sprite === null && !p.hidden), "결과 발표 뒤 대기실로 복귀 (기본 아바타)");

// 학생이 나가도 오류 없이 처리
fire("say", teacher, "!시작");
const leaver = players.find((p) => p.tag.role === "police")!;
players.splice(players.indexOf(leaver), 1);
fire("leave", leaver);
fire("say", teacher, "!종료");
assert(players.every((p) => p.tag.role === "none"), "!종료 명령으로 즉시 대기실");

console.log("\n모든 시험을 통과했어요.");
