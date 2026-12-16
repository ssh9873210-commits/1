// ZEP 없이 zep-dist/main.js를 시험하는 모의 실행기: npm run zep:build && npm run zep:test
// ZEP의 App/Map/플레이어를 흉내 내서 선생님 1명 + 학생 32명이 한 판을 진행해요.
//   1) 기본 맵 (56x38, 벽 자동 설치)
//   2) 선생님이 직접 만든 맵 (30x20, 지정영역 '감옥', '구출', '경찰출발' + 직접 칠한 벽)
// 진짜 ZEP의 움직임/충돌과 똑같지는 않아요. 규칙과 흐름이 맞는지 확인하는 용도예요.
import { readFileSync } from "node:fs";
import { MAP_ROWS } from "../shared/map";

const CODE = readFileSync("zep-dist/main.js", "utf8");

function assert(cond: unknown, msg: string) {
  if (!cond) {
    console.error("❌ 실패:", msg);
    process.exit(1);
  }
  console.log("✅", msg);
}

type Cb = (...args: any[]) => void;
type Loc = { name: string; x: number; y: number; width: number; height: number };
type MapSpec = { width: number; height: number; walls: Set<string>; locations: Loc[] };

class Player {
  tag: any = undefined;
  moveSpeed = 80;
  sprite: any = null;
  title: string | null = null;
  titleColor = 0;
  hidden = false;
  displayRatio = 1;
  cameraEffect = 0;
  cameraEffectParam1 = 0;
  enableFreeView: boolean | null = null;
  constructor(public zep: Zep, public id: string, public name: string, public role: number, public tileX: number, public tileY: number) {}
  sendUpdated() {}
  spawnAt(x: number, y: number) {
    this.tileX = x;
    this.tileY = y;
  }
  showCenterLabel(t: string) {
    this.zep.log.push(`[${this.name}] ${t}`);
  }
  sendMessage(t: string) {
    this.zep.log.push(`[${this.name}에게] ${t}`);
  }
  showWidget() {
    return { sendMessage: (m: any) => this.zep.hud.push(m), destroy: () => true };
  }
}

class Zep {
  hooks: Record<string, Cb[]> = {};
  now = 0;
  timers: { at: number; cb: Cb }[] = [];
  log: string[] = [];
  hud: any[] = [];
  sprites: any[] = [];
  players: Player[] = [];
  putEffects = 0;

  constructor(public map: MapSpec) {
    const ev = (name: string) => ({ Add: (cb: Cb) => (this.hooks[name] ??= []).push(cb) });
    const zep = this;
    const App = {
      get players() {
        return zep.players;
      },
      get playerCount() {
        return zep.players.length;
      },
      onInit: ev("init"),
      onStart: ev("start"),
      onUpdate: ev("update"),
      onJoinPlayer: ev("join"),
      onLeavePlayer: ev("leave"),
      onSay: ev("say"),
      onPlayerTouched: ev("touch"),
      addOnKeyDown: () => {},
      loadSpritesheet: (file: string, w: number, h: number, anims: any) => {
        const s = { file, w, h, anims };
        zep.sprites.push(s);
        return s;
      },
      showCenterLabel: (t: string) => zep.log.push(`[전체] ${t}`),
      sayToAll: (t: string) => zep.log.push(`[채팅] ${t}`),
      runLater: (cb: Cb, sec: number) => zep.timers.push({ at: zep.now + sec, cb }),
    };
    const Map = {
      width: map.width,
      height: map.height,
      putTileEffect: (x: number, y: number, type: number) => {
        if (type === 1) {
          zep.putEffects++;
          map.walls.add(`${x},${y}`);
        }
      },
      hasLocation: (name: string) => map.locations.some((l) => l.name === name),
      getLocationList: (name: string) => map.locations.filter((l) => l.name === name).map(({ x, y, width, height }) => ({ x, y, width, height, label: name })),
      getTile: (layer: number, x: number, y: number) => (layer === 2 && map.walls.has(`${x},${y}`) ? 1 : -1),
    };
    new Function("App", "Map", CODE)(App, Map);
  }

  fire(name: string, ...args: any[]) {
    (this.hooks[name] ?? []).forEach((cb) => cb(...args));
  }
  blocked(x: number, y: number) {
    return x < 0 || y < 0 || x >= this.map.width || y >= this.map.height || this.map.walls.has(`${x},${y}`);
  }
  join(p: Player) {
    this.players.push(p);
    this.fire("join", p);
  }
  advance(seconds: number, onStep?: () => void) {
    const dt = 0.02;
    for (let i = 0; i < seconds / dt; i++) {
      this.now += dt;
      for (let k = this.timers.length - 1; k >= 0; k--) if (this.timers[k].at <= this.now) this.timers.splice(k, 1)[0].cb();
      this.fire("update", dt);
      onStep?.();
    }
  }
  chat(prefix: string) {
    return this.log.filter((l) => l.startsWith("[채팅]") && l.includes(prefix));
  }
}

/** 봇 움직임: 경찰은 가까운 도둑 쪽으로, 도둑은 돌아다니다가 가끔 구출 발판 쪽으로 */
function botMoves(zep: Zep, pads: { x: number; y: number }[]) {
  let clock = 0;
  return () => {
    clock += 0.02;
    if (clock < 0.25) return;
    clock = 0;
    const step = (p: Player, tx: number, ty: number) => {
      const options = [
        [Math.sign(tx - p.tileX), 0],
        [0, Math.sign(ty - p.tileY)],
        [Math.random() < 0.5 ? 1 : -1, 0],
        [0, Math.random() < 0.5 ? 1 : -1],
      ].filter(([dx, dy]) => dx || dy);
      for (const [dx, dy] of options) {
        const nx = p.tileX + dx;
        const ny = p.tileY + dy;
        if (zep.blocked(nx, ny)) continue;
        const other = zep.players.find((o) => o !== p && !o.hidden && o.tileX === nx && o.tileY === ny);
        if (other) {
          zep.fire("touch", p, other, nx, ny); // ZEP처럼 부딪히면 터치 이벤트
          return;
        }
        p.tileX = nx;
        p.tileY = ny;
        return;
      }
    };
    for (const p of zep.players) {
      if (p.moveSpeed === 0 || !p.tag || p.tag.role === "none") continue;
      if (p.tag.role === "police") {
        const free = zep.players.filter((o) => o.tag.role === "thief" && !o.tag.jailed);
        free.sort((a, b) => Math.abs(a.tileX - p.tileX) + Math.abs(a.tileY - p.tileY) - (Math.abs(b.tileX - p.tileX) + Math.abs(b.tileY - p.tileY)));
        if (free[0]) step(p, free[0].tileX, free[0].tileY);
      } else if (p.tag.jailed) {
        step(p, p.tileX + (Math.random() < 0.5 ? 1 : -1), p.tileY);
      } else {
        const pad = pads[Number(p.id.replace(/\D/g, "")) % pads.length];
        const goPad = Math.random() < 0.3;
        step(p, goPad ? pad.x : p.tileX + Math.round(Math.random() * 6 - 3), goPad ? pad.y : p.tileY + Math.round(Math.random() * 6 - 3));
      }
    }
  };
}

/** 한 판 진행 공통 시험 */
function playRound(zep: Zep, label: string, inJail: (p: Player) => boolean, pads: { x: number; y: number }[]) {
  const teacher = zep.players[0];
  zep.fire("say", teacher, "!관전");
  zep.fire("say", teacher, "!시작 1");
  const cops = zep.players.filter((p) => p.tag.role === "police");
  const thieves = zep.players.filter((p) => p.tag.role === "thief");
  assert(cops.length === 8 && thieves.length === 24, `[${label}] 역할 배정: 경찰 ${cops.length}명, 도둑 ${thieves.length}명`);
  assert(teacher.tag.role === "none" && teacher.hidden, `[${label}] 관전하는 선생님은 다른 사람에게 안 보임`);
  assert(cops.every((p) => p.moveSpeed === 0), `[${label}] 준비 시간 동안 경찰은 멈춤`);
  assert(
    [...cops, ...thieves].every((p) => p.displayRatio === 1.6 && p.cameraEffect === 1 && p.cameraEffectParam1 === 260 && p.enableFreeView === false),
    `[${label}] 시야 제한: 확대 1.6 + 스포트라이트 260 + 둘러보기 금지`,
  );
  assert(teacher.displayRatio === 0.7 && teacher.cameraEffect === 0, `[${label}] 관전자는 넓게 보고 어둡지 않음`);

  let padTested = false;
  let protectedSeen = false;
  const move = botMoves(zep, pads);
  zep.advance(75, () => {
    move();
    if (!padTested) {
      const jailedNow = zep.players.filter((o) => o.tag.jailed);
      const runner = zep.players.find((o) => o.tag.role === "thief" && !o.tag.jailed && !o.title?.includes("무적"));
      if (jailedNow.length >= 2 && runner) {
        padTested = true;
        runner.tileX = pads[0].x;
        runner.tileY = pads[0].y;
      }
    }
    if (zep.players.some((p) => p.title === "⭐ 무적")) protectedSeen = true;
    for (const p of zep.players) {
      if (p.tag.jailed && !inJail(p)) {
        console.error(`❌ [${label}] 감옥 밖에 있는 갇힌 도둑:`, p.name, p.tileX, p.tileY);
        process.exit(1);
      }
    }
  });
  assert(zep.chat("잡았어요").length > 0, `[${label}] 터치로 체포 (${zep.chat("잡았어요").length}번)`);
  assert(zep.chat("구출했어요").length > 0, `[${label}] 구출 발판으로 구출 (${zep.chat("구출했어요").length}번)`);
  assert(protectedSeen, `[${label}] 구출된 도둑에게 무적 표시`);
  assert(zep.chat("승리").length > 0, `[${label}] 결과 발표: ${zep.chat("승리")[0]}`);
  zep.advance(10);
  assert(
    zep.players.every((p) => p.tag.role === "none" && p.sprite === null && !p.hidden && p.displayRatio === 1 && p.cameraEffect === 0),
    `[${label}] 결과 발표 뒤 대기실 복귀 (기본 아바타, 시야 원래대로)`,
  );
}

// ================================================================== 1) 기본 맵
{
  console.log("\n— 기본 맵 —");
  const SOLID = "#TFXBW";
  const zep = new Zep({ width: MAP_ROWS[0].length, height: MAP_ROWS.length, walls: new Set(), locations: [] });
  zep.fire("init");
  const solidCount = MAP_ROWS.join("").split("").filter((c) => SOLID.includes(c)).length;
  assert(zep.putEffects === solidCount, `통과 불가 타일 자동 설치 (${zep.putEffects}칸)`);
  zep.fire("start");
  assert(zep.chat("준비 완료 (기본 맵)").length === 1, "기본 맵 모드로 인식");

  // 스프라이트: 기본 동작만, 서 있을 때는 한 장면, 손동작 프레임(35~41) 사용 안 함
  const anims = zep.sprites.map((s) => s.anims);
  assert(zep.sprites.length === 2, "스프라이트는 경찰/도둑 2종류만 (인사·감옥 전용 없음)");
  assert(anims.every((a) => ["down_idle", "left_idle", "right_idle", "up_idle"].every((k) => a[k].length === 1)), "가만히 있을 때 한 장면으로 멈춤");
  assert(anims.every((a) => Object.values(a).flat().every((f: any) => f <= 19)), "걷기 프레임(0~19)만 사용, 춤(0 키)도 서 있는 모습");

  const plaza: { x: number; y: number }[] = [];
  const pads: { x: number; y: number }[] = [];
  MAP_ROWS.forEach((row, y) =>
    [...row].forEach((c, x) => {
      if (c === ":") plaza.push({ x, y });
      if (c === "R") pads.push({ x, y });
    }),
  );
  zep.join(new Player(zep, "t", "선생님", 3001, 0, 0));
  for (let i = 0; i < 32; i++) zep.join(new Player(zep, `s${i}`, `학생${i + 1}`, 0, 0, 0));
  assert(zep.players.every((p) => MAP_ROWS[p.tileY][p.tileX] === ":"), "입장하면 광장에서 시작");

  zep.fire("say", zep.players[3], "!시작");
  assert(zep.players.every((p) => p.tag.role === "none"), "학생은 !시작 명령을 쓸 수 없음");

  playRound(zep, "기본 맵", (p) => MAP_ROWS[p.tileY][p.tileX] === "J", pads);

  // 시야 명령어
  zep.fire("say", zep.players[0], "!시야 400");
  zep.fire("say", zep.players[0], "!줌 2");
  zep.fire("say", zep.players[0], "!관전");
  zep.fire("say", zep.players[0], "!시작");
  const someone = zep.players.find((p) => p.tag.role !== "none")!;
  assert(someone.cameraEffectParam1 === 400 && someone.displayRatio === 2, "!시야 / !줌 명령으로 시야 조절");
  zep.fire("say", zep.players[0], "!종료");
  assert(zep.players.every((p) => p.tag.role === "none"), "!종료 명령으로 즉시 대기실");
}

// ================================================================== 2) 직접 만든 맵
{
  console.log("\n— 직접 만든 맵 (30x20, 지정영역 사용) —");
  const W = 30;
  const H = 20;
  const walls = new Set<string>();
  // 바깥 테두리 + 가운데 감옥 둘레(12~17, 7~12), 아래쪽에 문 없음
  for (let x = 0; x < W; x++) {
    walls.add(`${x},0`);
    walls.add(`${x},${H - 1}`);
  }
  for (let y = 0; y < H; y++) {
    walls.add(`0,${y}`);
    walls.add(`${W - 1},${y}`);
  }
  for (let x = 12; x <= 17; x++) {
    walls.add(`${x},7`);
    walls.add(`${x},12`);
  }
  for (let y = 7; y <= 12; y++) {
    walls.add(`12,${y}`);
    walls.add(`17,${y}`);
  }
  walls.add("5,5");
  walls.add("24,14");
  const locations: Loc[] = [
    { name: "감옥", x: 13, y: 8, width: 4, height: 4 },
    { name: "구출", x: 14, y: 6, width: 2, height: 1 },
    { name: "경찰출발", x: 9, y: 9, width: 2, height: 2 },
  ];

  // 지정영역이 빠지면 시작하지 않고 알려 줘요
  const broken = new Zep({ width: W, height: H, walls: new Set(walls), locations: locations.filter((l) => l.name !== "구출") });
  broken.fire("init");
  broken.fire("start");
  broken.join(new Player(broken, "t", "선생님", 3001, 2, 2));
  broken.join(new Player(broken, "s", "학생", 0, 3, 3));
  broken.fire("say", broken.players[0], "!시작");
  assert(broken.players.every((p) => p.tag.role === "none") && broken.log.some((l) => l.includes("지정영역이 필요해요: 구출")), "'구출' 지정영역이 없으면 시작 대신 안내");

  const zep = new Zep({ width: W, height: H, walls, locations });
  zep.fire("init");
  assert(zep.putEffects === 0, "직접 만든 맵에는 벽을 자동으로 깔지 않음");
  zep.fire("start");
  assert(zep.chat("준비 완료 (직접 만든 맵)").length === 1, "직접 만든 맵 모드로 인식");

  // ZEP 기본 스폰 위치에서 시작 ('대기실' 지정영역이 없으므로)
  zep.join(new Player(zep, "t", "선생님", 3001, 3, 3));
  for (let i = 0; i < 32; i++) zep.join(new Player(zep, `s${i}`, `학생${i + 1}`, 0, 2 + (i % 8), 2 + Math.floor(i / 8)));

  const inJail = (p: Player) => p.tileX >= 13 && p.tileX <= 16 && p.tileY >= 8 && p.tileY <= 11;
  playRound(zep, "직접 만든 맵", inJail, [{ x: 14, y: 6 }]);
}

console.log("\n모든 시험을 통과했어요.");
