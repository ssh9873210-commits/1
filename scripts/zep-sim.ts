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

type Widget = { file: string; msgs: any[]; handlers: Cb[]; destroyed: boolean; sendMessage: (m: any) => void; destroy: () => void; onMessage: { Add: (cb: Cb) => void } };

class Player {
  tag: any = undefined;
  dir = 4;
  isMobile = false;
  disableAttack = false;
  attackType = 0;
  attackParam1 = 0;
  attackParam2 = 0;
  widgets: Record<string, Widget> = {};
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
  showWidget(file: string) {
    const w: Widget = {
      file,
      msgs: [],
      handlers: [],
      destroyed: false,
      sendMessage: (m: any) => {
        w.msgs.push(m);
        if (file === "hud.html") this.zep.hud.push(m);
      },
      destroy: () => {
        w.destroyed = true;
      },
      onMessage: { Add: (cb: Cb) => w.handlers.push(cb) },
    };
    this.widgets[file] = w;
    return w;
  }
  /** 위젯이 열려 있는지 */
  open(file: string) {
    const w = this.widgets[file];
    return !!w && !w.destroyed;
  }
  /** 위젯에서 클릭한 것처럼 앱으로 메시지 */
  click(file: string, data: any) {
    const w = this.widgets[file];
    if (!w || w.destroyed) throw new Error(`${this.name}: ${file} 위젯이 없어요`);
    w.handlers.forEach((cb) => cb(this, data));
  }
  last(file: string, type: string) {
    const w = this.widgets[file];
    return w ? [...w.msgs].reverse().find((m) => m.type === type) : undefined;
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
  keys: Record<number, Cb[]> = {};
  objects = new globalThis.Map<string, any>();
  objectPuts = 0;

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
      addOnKeyDown: (code: number, cb: Cb) => (zep.keys[code] ??= []).push(cb),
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
      putObject: (x: number, y: number, res: any) => {
        if (res) {
          zep.objects.set(`${x},${y}`, res);
          zep.objectPuts++;
        } else zep.objects.delete(`${x},${y}`);
      },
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
  press(p: Player, code: number) {
    (this.keys[code] ?? []).forEach((cb) => cb(p));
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
      if (!p.tag || p.tag.role === "none") continue;
      if (Math.random() < 0.03) zep.press(p, p.tag.item === "taser" ? 90 : 81); // 가끔 아이템 사용
      if (p.moveSpeed === 0) continue;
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

  // 아이템 고르기 20초: 모두 멈춤, 카드 5장
  const players = [...cops, ...thieves];
  assert(players.every((p) => p.moveSpeed === 0 && p.open("items.html")), `[${label}] 아이템 고르기: 모두 멈추고 카드 창이 열림`);
  assert(!teacher.open("items.html"), `[${label}] 관전자에게는 카드 창 없음`);
  const copCards = cops[0].last("items.html", "cards");
  const thiefCards = thieves[0].last("items.html", "cards");
  assert(copCards.items.map((i: any) => i.name).join() === "탐지견,테이저건,지명수배,헬기지원,통행금지", `[${label}] 경찰 카드: ${copCards.items.map((i: any) => i.icon + i.name).join(" ")}`);
  assert(thiefCards.items.map((i: any) => i.name).join() === "은신,전력질주,열쇠,탈옥,분장", `[${label}] 도둑 카드: ${thiefCards.items.map((i: any) => i.icon + i.name).join(" ")}`);
  assert(thiefCards.items.every((i: any) => i.desc && i.icon) && thiefCards.left === 20, `[${label}] 카드마다 그림, 이름, 설명 + 20초`);
  // 절반은 카드 클릭, 몇 명은 숫자 키, 나머지는 시간 초과로 무작위
  players.slice(0, 12).forEach((p, i) => p.click("items.html", { type: "pick", id: p.last("items.html", "cards").items[i % 5].id }));
  players.slice(12, 16).forEach((p, i) => zep.press(p, 49 + i));
  assert(players.slice(0, 16).every((p) => p.tag.item), `[${label}] 카드 클릭/숫자 키로 선택`);
  assert(players[0].last("items.html", "picked")?.id === players[0].tag.item, `[${label}] 선택하면 카드 창에 표시`);
  players[0].click("items.html", { type: "pick", id: players[0].last("items.html", "cards").items[4].id });
  assert(players[0].tag.item === players[0].last("items.html", "cards").items[0].id, `[${label}] 한 번 고르면 바꿀 수 없음`);
  zep.advance(19);
  assert(players.slice(16).every((p) => !p.tag.item) && players.every((p) => p.moveSpeed === 0), `[${label}] 19초까지는 기다림`);
  zep.advance(1.1);
  assert(players.every((p) => p.tag.item && !p.open("items.html") && p.open("skill.html")), `[${label}] 20초가 지나면 무작위 선택, 카드 닫고 스킬 아이콘 표시`);
  assert(cops.every((p) => p.moveSpeed === 0) && thieves.every((p) => p.moveSpeed === 90), `[${label}] 준비 시간: 경찰 멈춤, 도둑 속도 90`);
  assert(players.every((p) => p.last("skill.html", "skill")?.name), `[${label}] 스킬 아이콘에 아이템 이름/그림 전송`);
  const plain = players.filter((p) => p.tag.item !== "dog");
  assert(
    plain.every((p) => p.displayRatio === 1.6 && p.cameraEffect === 1 && p.cameraEffectParam1 === 260 && p.enableFreeView === false),
    `[${label}] 시야 제한: 확대 1.6 + 스포트라이트 260 + 둘러보기 금지`,
  );
  assert(teacher.displayRatio === 0.7 && teacher.cameraEffect === 0, `[${label}] 관전자는 넓게 보고 어둡지 않음`);

  let padTested = false;
  let protectedSeen = false;
  const move = botMoves(zep, pads);
  let maxBarriers = 0;
  zep.advance(70, () => {
    maxBarriers = Math.max(maxBarriers, zep.objects.size);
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
  const used = zep.log.filter((l) => /은신!|전력질주!|분장!|명중|빗나갔|헬기 지원|탈옥 성공/.test(l)).length + zep.chat("통행금지").length;
  assert(used > 0, `[${label}] 봇들이 게임 중 아이템 사용 (${used}번, 바리케이드 최대 ${maxBarriers}칸)`);
  assert(zep.chat("잡았어요").length > 0, `[${label}] 터치로 체포 (${zep.chat("잡았어요").length}번)`);
  assert(zep.chat("구출했어요").length > 0, `[${label}] 구출 발판으로 구출 (${zep.chat("구출했어요").length}번)`);
  assert(protectedSeen, `[${label}] 구출된 도둑에게 무적 표시`);
  assert(zep.chat("승리").length > 0, `[${label}] 결과 발표: ${zep.chat("승리")[0]}`);
  zep.advance(10);
  assert(
    zep.players.every((p) => p.tag.role === "none" && p.sprite === null && !p.hidden && p.displayRatio === 1 && p.cameraEffect === 0),
    `[${label}] 결과 발표 뒤 대기실 복귀 (기본 아바타, 시야 원래대로)`,
  );
  assert(zep.objects.size === 0 && zep.players.every((p) => !p.open("skill.html") && !p.open("radar.html") && !p.tag.item), `[${label}] 바리케이드, 스킬 아이콘, 아이템 모두 정리`);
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
  assert(zep.chat("준비 완료 (기본 맵,").length === 1, "기본 맵 모드로 인식");

  // 스프라이트: 기본 동작만, 서 있을 때는 한 장면, 손동작 프레임(35~41) 사용 안 함
  const chars = zep.sprites.filter((s) => s.anims);
  const anims = chars.map((s) => s.anims);
  assert(chars.length === 2 && zep.sprites.length === 3, "캐릭터 스프라이트는 경찰/도둑 2종류만 (+ 바리케이드 그림)");
  console.log("   " + zep.log.concat().filter((l) => l.includes("길목")).join(""));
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
    { name: "통행금지", x: 22, y: 3, width: 1, height: 4 },
    { name: "통행금지", x: 4, y: 14, width: 3, height: 1 },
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
  assert(zep.chat("준비 완료 (직접 만든 맵, 통행금지 길목 2곳)").length === 1, "직접 만든 맵 모드로 인식 + '통행금지' 지정영역 2곳");

  // ZEP 기본 스폰 위치에서 시작 ('대기실' 지정영역이 없으므로)
  zep.join(new Player(zep, "t", "선생님", 3001, 3, 3));
  for (let i = 0; i < 32; i++) zep.join(new Player(zep, `s${i}`, `학생${i + 1}`, 0, 2 + (i % 8), 2 + Math.floor(i / 8)));

  const inJail = (p: Player) => p.tileX >= 13 && p.tileX <= 16 && p.tileY >= 8 && p.tileY <= 11;
  playRound(zep, "직접 만든 맵", inJail, [{ x: 14, y: 6 }]);
}

// ================================================================== 3) 아이템 하나씩
{
  console.log("\n— 아이템 하나씩 (기본 맵, 경찰 5 / 도둑 5) —");
  const zep = new Zep({ width: MAP_ROWS[0].length, height: MAP_ROWS.length, walls: new Set(), locations: [] });
  zep.fire("init");
  zep.fire("start");
  const teacher = new Player(zep, "t", "선생님", 3001, 0, 0);
  zep.join(teacher);
  for (let i = 0; i < 10; i++) zep.join(new Player(zep, `s${i}`, `학생${i + 1}`, 0, 0, 0));
  zep.fire("say", teacher, "!관전");
  zep.fire("say", teacher, "!경찰 5");
  zep.fire("say", teacher, "!시작 5");
  const cops = zep.players.filter((p) => p.tag.role === "police");
  const thieves = zep.players.filter((p) => p.tag.role === "thief");
  const copItems = ["dog", "taser", "wanted", "heli", "curfew"];
  const thiefItems = ["stealth", "sprint", "key", "jailbreak", "disguise"];
  cops.forEach((p, i) => p.click("items.html", { type: "pick", id: copItems[i] }));
  thieves.forEach((p, i) => p.click("items.html", { type: "pick", id: thiefItems[i] }));
  const [dog, taser, wanted, heli, curfew] = cops;
  const [stealth, sprint, keyT, breaker, disguise] = thieves;
  zep.advance(1.2);
  assert(zep.players.every((p) => p.tag.role === "none" || !p.open("items.html")), "모두 고르면 20초를 기다리지 않고 바로 출발 준비");
  assert(dog.displayRatio === 1.28 && dog.cameraEffectParam1 === 390, `🐕 탐지견: 시야 넓게 (확대 ${dog.displayRatio}, 밝은 원 ${dog.cameraEffectParam1})`);
  assert(wanted.open("radar.html") && dog.open("radar.html") && !taser.open("radar.html"), "📜🐕 지명수배/탐지견 경찰에게만 작은 지도");
  zep.advance(5);
  assert(cops.every((p) => p.moveSpeed === 100) && thieves.every((p) => p.moveSpeed === 90), "출발: 경찰 100, 도둑 90");
  const skill = (p: Player) => p.last("skill.html", "skill");
  assert(skill(stealth).state === "ready" && skill(dog).state === "passive", "스킬 아이콘: 사용 가능 / 지속형 표시");

  const place = (p: Player, x: number, y: number) => {
    p.tileX = x;
    p.tileY = y;
  };
  // 겹치지 않게 모두 아래쪽 빈 길에 세워 둬요 (y=36)
  zep.players.forEach((p, i) => place(p, 2 + i * 2, 36));
  place(teacher, 1, 1);

  // 🚁 헬기지원
  zep.press(heli, 81);
  assert(heli.cameraEffect === 0 && heli.displayRatio === 0.45, "🚁 헬기지원: 어둠 없이 맵 전체 (확대 0.45)");
  assert(skill(heli).state === "active" && skill(heli).total === 10, "🚁 사용 중 표시 (10초)");
  zep.advance(10.2);
  assert(heli.cameraEffect === 1 && heli.displayRatio === 1.6, "🚁 10초 뒤 원래 시야");
  assert(skill(heli).state === "cooldown" && skill(heli).total === 30, "🚁 쿨타임 표시 (시계 방향, 30초 기준)");
  zep.press(heli, 81);
  assert(heli.cameraEffect === 1, "🚁 쿨타임 중에는 다시 못 씀");

  // 💨 전력질주
  zep.press(sprint, 81);
  assert(sprint.moveSpeed === 180, "💨 전력질주: 속도 2배 (180)");
  zep.advance(4.2);
  assert(sprint.moveSpeed === 90 && skill(sprint).state === "cooldown" && skill(sprint).total === 20, "💨 4초 뒤 원래 속도, 쿨타임 20초");

  // 👻 은신
  zep.press(stealth, 81);
  assert(stealth.hidden && stealth.moveSpeed === 45, "👻 은신: 투명 + 속도 절반 (45)");
  zep.fire("touch", taser, stealth, 0, 0);
  place(taser, stealth.tileX, stealth.tileY);
  zep.advance(0.2);
  assert(!stealth.tag.jailed, "👻 일반 경찰은 은신한 도둑을 못 잡음 (겹쳐도)");
  place(taser, 2, 34);
  place(dog, stealth.tileX + 1, stealth.tileY);
  zep.advance(0.2);
  const dogMarks = dog.last("radar.html", "marks");
  assert(stealth.tag.jailed, "🐕 탐지견 경찰은 바로 옆의 은신한 도둑을 잡음");
  assert(!stealth.hidden, "👻 잡히면 은신 풀림");
  place(dog, 40, 36);

  // ⛓️ 탈옥
  place(heli, breaker.tileX + 1, breaker.tileY);
  zep.fire("touch", heli, breaker, 0, 0);
  assert(breaker.tag.jailed && skill(breaker).state === "cooldown" && skill(breaker).total === 5, "⛓️ 잡히면 5초 기다리는 아이콘");
  zep.press(breaker, 81);
  assert(breaker.tag.jailed, "⛓️ 5초 전에는 탈옥 못 함");
  zep.advance(5.1);
  assert(skill(breaker).state === "ready", "⛓️ 5초 뒤 사용 가능 표시");
  zep.press(breaker, 81);
  assert(!breaker.tag.jailed && MAP_ROWS[breaker.tileY][breaker.tileX] !== "J" && breaker.title === "⭐ 무적", "⛓️ 탈옥 성공 (감옥 밖, 잠깐 무적)");
  assert(skill(breaker).state === "used", "⛓️ 1번만 (다 씀)");

  // 🔑 열쇠 (은신 도둑이 감옥에 있음)
  place(keyT, 2, 36);
  zep.press(keyT, 81);
  assert(stealth.tag.jailed && keyT.tag.uses === 1, "🔑 감옥에서 멀면 안 써지고 횟수도 그대로");
  place(keyT, 22, 15);
  zep.press(keyT, 81);
  assert(!stealth.tag.jailed && keyT.tag.uses === 0 && skill(keyT).state === "used", "🔑 감옥 3칸 안에서 쓰면 모두 풀려남 (1번)");
  place(keyT, 2, 30);
  place(stealth, 6, 30);

  // 🎭 분장
  const thiefSprite = disguise.sprite;
  zep.press(disguise, 81);
  assert(disguise.sprite !== thiefSprite && disguise.sprite === taser.sprite && disguise.title === "👮 경찰" && disguise.moveSpeed === 90, "🎭 분장: 겉모습만 경찰, 속도 그대로");
  zep.advance(1);
  zep.fire("touch", taser, disguise, 0, 0);
  assert(disguise.tag.jailed, "🎭 분장해도 경찰에게 잡힘");
  assert(disguise.sprite === thiefSprite, "🎭 잡히면 도둑 모습으로");

  // ⚡ 테이저건 (오른쪽 4칸 앞의 도둑)
  place(taser, 2, 36);
  taser.dir = 3;
  place(sprint, 6, 36);
  assert(taser.disableAttack === false && taser.attackType === 2 && taser.attackParam1 === 5, "⚡ 테이저건 경찰만 Z키 원거리 공격 (5칸)");
  assert(dog.disableAttack === true, "다른 경찰/도둑은 Z키 공격 꺼짐");
  zep.press(taser, 90);
  assert(sprint.moveSpeed === 0 && sprint.title === "⚡ 기절" && taser.tag.uses === 1, "⚡ 명중: 도둑 제자리 정지, 남은 1발");
  zep.press(taser, 90);
  assert(taser.tag.uses === 1 && skill(taser).state === "cooldown" && taser.disableAttack === true, "⚡ 쿨타임 30초 중에는 못 쏨");
  zep.advance(3.1);
  assert(sprint.moveSpeed === 90 && sprint.title === "🏃 도둑", "⚡ 3초 뒤 다시 움직임");
  place(sprint, 9, 36);
  zep.advance(27);
  assert(skill(taser).state === "ready", "⚡ 30초 뒤 다시 사용 가능");
  zep.press(taser, 90);
  assert(sprint.moveSpeed === 90 && taser.tag.uses === 0, "⚡ 5칸보다 멀면 빗나감");
  zep.advance(31);
  zep.press(taser, 90);
  assert(skill(taser).state === "used", "⚡ 2발 다 쓰면 끝");

  // 📜 지명수배
  zep.advance(0.6);
  const marks = () => wanted.last("radar.html", "marks").marks;
  const free = () => thieves.filter((p) => !p.tag.jailed);
  assert(marks().length === Math.min(3, free().length) && wanted.tag.wantedUsed >= 3 && wanted.tag.wantedUsed <= 7, `📜 도둑 3명 위치 표시 (${marks().map((m: any) => m.n).join(", ")})`);
  const target = zep.players.find((p) => p.id === wanted.tag.wantedTargets[0])!;
  zep.press(target, 81); // 은신/분장해도 추적은 계속
  zep.advance(0.6);
  assert(wanted.tag.wantedTargets.includes(target.id), "📜 은신/분장해도 추적 유지");
  zep.advance(10);
  for (let round = 0; round < 8 && wanted.tag.wantedUsed < 7; round++) {
    const id = wanted.tag.wantedTargets[0];
    const th = zep.players.find((p) => p.id === id)!;
    th.tag.protectedUntil = 0;
    th.tag.stealthUntil = 0;
    zep.fire("touch", wanted, th, 0, 0);
    zep.advance(0.6);
    // 바로 다시 구출해서 도둑이 남아 있게
    const helper = free().find((p) => !wanted.tag.wantedTargets.includes(p.id)) ?? free()[0];
    place(helper, 27, 14);
    zep.advance(0.3);
    place(helper, 2 + Math.floor(Math.random() * 20), 36);
    zep.advance(0.6);
  }
  assert(wanted.tag.wantedUsed === 7, "📜 잡히면 다른 도둑으로 바꿔 추적, 탈옥/구출된 도둑도 다시 추적 (총 7번)");
  const before = wanted.tag.wantedTargets.length;
  const last = zep.players.find((p) => p.id === wanted.tag.wantedTargets[0])!;
  last.tag.protectedUntil = 0;
  last.tag.stealthUntil = 0;
  zep.fire("touch", wanted, last, 0, 0);
  zep.advance(0.6);
  assert(wanted.tag.wantedTargets.length === before - 1 && wanted.tag.wantedUsed === 7, "📜 7번을 다 쓰면 더 늘지 않음");
  // 감옥에 있는 도둑 다시 풀기
  place(keyT, 27, 14);
  zep.advance(0.3);
  place(keyT, 2, 30);

  // 🚧 통행금지
  const putsBefore = zep.objectPuts;
  zep.press(curfew, 81);
  assert(zep.objects.size > 0 && zep.objectPuts > putsBefore, `🚧 통행금지: 길목에 바리케이드 ${zep.objects.size}칸`);
  const [bx, by] = [...zep.objects.keys()][0].split(",").map(Number);
  const runner = free()[0];
  place(runner, bx, by);
  zep.advance(0.04);
  assert(!(runner.tileX === bx && runner.tileY === by), "🚧 도둑은 바리케이드를 못 지나감");
  place(curfew, bx, by);
  zep.advance(0.2);
  assert(curfew.tileX === bx && curfew.tileY === by, "🚧 경찰은 지나갈 수 있음");
  place(curfew, 50, 36);
  zep.advance(7);
  assert(zep.objects.size === 0, "🚧 7초 뒤 바리케이드 사라짐");
  assert(skill(curfew).state === "cooldown", "🚧 쿨타임 30초");

  // 클릭으로도 사용 (모바일)
  zep.advance(30);
  heli.click("skill.html", { type: "use" });
  assert(heli.cameraEffect === 0, "스킬 아이콘을 눌러도 사용 (모바일)");

  zep.fire("say", teacher, "!종료");
  assert(zep.players.every((p) => !p.hidden && p.tag.item === null && p.moveSpeed === 90), "!종료 하면 아이템 효과 모두 해제");
}

// ================================================================== 4) 준비된 도시 맵 (100x100, zep/maps/city-100.txt)
{
  console.log("\n— 준비된 도시 맵 (100x100) —");
  const CITY = readFileSync("zep/maps/city-100.txt", "utf8").split(/\r?\n/).filter((l) => l.trim() && !l.startsWith("//"));
  const at = (x: number, y: number) => CITY[y][x];
  const zep = new Zep({ width: 100, height: 100, walls: new Set(), locations: [] });
  zep.fire("init");
  const wallCount = CITY.join("").split("").filter((c) => c === "#").length;
  assert(zep.putEffects === wallCount, `벽 자동 설치 (${wallCount}칸)`);
  zep.fire("start");
  assert(zep.chat("준비 완료 (준비된 맵 city-100, 통행금지 길목").length === 1, `준비된 맵으로 인식: ${zep.chat("준비 완료")[0]}`);
  zep.join(new Player(zep, "t", "선생님", 3001, 0, 0));
  for (let i = 0; i < 32; i++) zep.join(new Player(zep, `s${i}`, `학생${i + 1}`, 0, 0, 0));
  assert(zep.players.every((p) => at(p.tileX, p.tileY) === "L"), "입장하면 공원(대기실)에서 시작");
  const pads: { x: number; y: number }[] = [];
  CITY.forEach((r, y) => [...r].forEach((c, x) => c === "R" && pads.push({ x, y })));
  playRound(zep, "도시 맵", (p) => at(p.tileX, p.tileY) === "J", pads);

  // 선생님이 지정영역을 직접 칠한 경우에도 벽은 깔려요
  const custom = new Zep({ width: 100, height: 100, walls: new Set(), locations: [{ name: "감옥", x: 44, y: 44, width: 12, height: 7 }, { name: "구출", x: 49, y: 55, width: 2, height: 1 }, { name: "경찰출발", x: 5, y: 18, width: 4, height: 4 }] });
  custom.fire("init");
  custom.fire("start");
  assert(custom.putEffects === wallCount && custom.chat("직접 만든 맵 + city-100 벽").length === 1, "지정영역을 칠해도 도시 맵 벽은 자동으로 깔림");
}

console.log("\n모든 시험을 통과했어요.");
