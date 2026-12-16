// =====================================================================
//  경찰과 도둑 - ZEP 스크립트 앱 (일반 앱)
//  이 파일은 원본이에요. `npm run zep:build`가 맵 데이터를 넣어서 main.js로 만들어요.
// =====================================================================

// ---------------------------------------------------------------- 설정
const DEFAULT_MINUTES = 3; // 라운드 시간 (분)
const COUNTDOWN_SECONDS = 5; // 시작 후 경찰이 못 움직이는 시간
const PROTECT_SECONDS = 3; // 구출된 도둑이 잡히지 않는 시간
const THIEF_SPEED = 80; // ZEP 기본 속도 80
const POLICE_SPEED = 85; // 경찰이 아주 조금 빨라요
const JAILED_SPEED = 40; // 감옥 안에서는 천천히
const MANAGER_ROLE = 1000; // 이 권한 이상만 명령어 사용 (편집자 1000, 스태프 2000, 관리자 3000, 소유자 3001)

// 시야 (게임 중 경찰/도둑만 적용, 선생님 명령어로 바로 조절 가능)
const DEFAULT_ZOOM = 1.6; // 화면 확대 (1 = 보통, 클수록 좁게 보여요)
const DEFAULT_VISION = 260; // 스포트라이트 밝은 원 크기 (클수록 넓게, 0이면 끔)
const SPECTATOR_ZOOM = 0.7; // 관전자는 넓게 봐요

// 직접 만든 맵에서 쓰는 지정영역 이름 (맵 에디터 > 타일 효과 > 지정영역)
const LOC = {
  jail: ["감옥", "jail"], // 필수: 감옥 안쪽 (둘레는 '통과 불가'로 막아 주세요)
  pad: ["구출", "rescue"], // 필수: 구출 발판 (여러 개 가능)
  police: ["경찰출발", "police"], // 필수: 경찰 출발 지점
  thief: ["도둑출발", "thief"], // 선택: 도둑 출발 지점 (없으면 감옥에서 먼 빈 칸)
  release: ["풀려남", "release"], // 선택: 구출된 도둑이 나오는 곳 (없으면 구출 발판 근처)
  lobby: ["대기실", "lobby"], // 선택: 입장/대기 위치 (없으면 ZEP 기본 스폰 위치)
};

// ---------------------------------------------------------------- 기본 맵 (빌드할 때 채워져요)
// 지정영역 '감옥'이 없고 맵 크기가 이 그림과 같으면 '기본 맵 모드'로 동작해요.
const MAP_ROWS = [
  "XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX",
  "X..........................,,..........................X",
  "X..T.#####..######..#####..,,..#####..######..#####...fX",
  "X....#####..######..#####..,,..#####..######..#####.B..X",
  "X.f..#####.f######..#####..,,..#####..######..#####....X",
  "X.T..#####..######..#####..,,..#####f.######..#####.B..X",
  "X....T...T...T...T...T...T.,,T...T...T...T...T...T.....X",
  "X..,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,..X",
  "X..,.....f.................,,.......................,..X",
  "X..,.####.#########f.T.T.T.,,..####.T.T.#####.......,.fX",
  "X..,.####.#########....f...,,..####...f.#####.#####.,..X",
  "X..,.####.#########........,,..####...T.#####.#####.,f.X",
  "X..,.####...........B::::::::::::::B...f#####.#####.,..X",
  "X..,.......####..T.f::::::::::::::::..Tf............,..X",
  "X..,.####..####.f...:::::::RR:::::::.f..f..f....f...,..X",
  "X..,.####f.####....f::::FFFFFFFF::::..B.B.BfB.BfB.B.,..X",
  "X..,.####f...f.f.T..::::FJJJJJJF::::ff.f.f..f.ff.f..,..X",
  "X..,..........f.....:PP:FJJJJJJF:PP:.f..f...........,..X",
  "X,,,,,,,,,,,,,,,,,,,:PP:FJJJJJJF:PP:,,,,,,,,,,,,,,,,,,,X",
  "X,,,,,,,,,,,,,,,,,,,:PP:FJJJJJJF:PP:,,,,,,,,,,,,,,,,,,,X",
  "X..,.f..............:PP:FJJJJJJF:PP:................,..X",
  "X..,.####.....f..##.::::FJJJJJJF::::..#####..######.,..X",
  "X..,.####..WWWWW.##.::::FFFFFFFF::::..#####.f######.,..X",
  "X..,.####.WWWWWWW##.:::::::RR:::::::..#####..######.,..X",
  "X..,.####.WWWWWWW...::::::::::::::::.......f.######.,..X",
  "X..,......WWWWWWW...B::::::::::::::B......T.f....f..,.fX",
  "X..,....B..WWWWW...........,,.........###...#######.,..X",
  "X..,.T...........B..f......,,.........###...#######.,..X",
  "X..,...B..T.fT.B..fB..T.fT.,,.T.f.T.B.###.T.#######.,..X",
  "X..,................f......,,f......f...............,..X",
  "X..,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,..X",
  "X....T...T...T...T...T...T.,,T...T...T...T...T...T...f.X",
  "X....#####..######..####...,,..#####..######..#####....X",
  "X..T.#####..######f.####...,,..#####..######f.#####fB..X",
  "X....#####..######.f####.B.,,..#####..######..#####....X",
  "X.T.........######.........,,..#####................T..X",
  "X................f.f.......,,..........................X",
  "XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX"
];
const SOLID = "#TFXBW";

function findTiles(chars) {
  const out = [];
  for (let y = 0; y < MAP_ROWS.length; y++) {
    for (let x = 0; x < MAP_ROWS[y].length; x++) {
      if (chars.indexOf(MAP_ROWS[y][x]) >= 0) out.push({ x: x, y: y });
    }
  }
  return out;
}

// ---------------------------------------------------------------- 맵 모드
// builtin: 기본 맵 그림 사용 (벽 자동 설치)
// custom:  선생님이 직접 만든 맵 + 지정영역 사용 (벽은 맵 에디터에서 직접)
let mapMode = "none";
const spots = { jail: [], pad: [], police: [], thief: [], release: [], lobby: [] };
const jailKeys = {};
const padKeys = {};
const key = function (x, y) {
  return x + "," + y;
};

function locationTiles(names) {
  const out = [];
  for (const name of names) {
    if (!Map.hasLocation(name)) continue;
    for (const loc of Map.getLocationList(name)) {
      const w = Math.max(1, loc.width || 1);
      const h = Math.max(1, loc.height || 1);
      for (let y = loc.y; y < loc.y + h; y++) {
        for (let x = loc.x; x < loc.x + w; x++) out.push({ x: x, y: y });
      }
    }
  }
  return out;
}

function isBlocked(x, y) {
  if (x < 0 || y < 0 || x >= Map.width || y >= Map.height) return true;
  // 1 = 벽 레이어, 2 = 타일 효과 레이어 (1 = 통과 불가)
  return Map.getTile(1, x, y) !== -1 || Map.getTile(2, x, y) === 1;
}

function centerOf(list) {
  let sx = 0;
  let sy = 0;
  for (const t of list) {
    sx += t.x;
    sy += t.y;
  }
  return { x: sx / Math.max(1, list.length), y: sy / Math.max(1, list.length) };
}

function setupMap() {
  const hasCustom = locationTiles(LOC.jail).length > 0;
  const builtinFits = MAP_ROWS.length > 0 && Map.width === MAP_ROWS[0].length && Map.height === MAP_ROWS.length;

  if (hasCustom) {
    mapMode = "custom";
    spots.jail = locationTiles(LOC.jail);
    spots.pad = locationTiles(LOC.pad);
    spots.police = locationTiles(LOC.police);
    spots.thief = locationTiles(LOC.thief);
    spots.release = locationTiles(LOC.release);
    spots.lobby = locationTiles(LOC.lobby);
  } else if (builtinFits) {
    mapMode = "builtin";
    // 기본 맵 그림대로 '통과 불가' 타일 자동 설치
    for (let y = 0; y < MAP_ROWS.length; y++) {
      for (let x = 0; x < MAP_ROWS[y].length; x++) {
        if (SOLID.indexOf(MAP_ROWS[y][x]) >= 0) Map.putTileEffect(x, y, 1); // 1 = 통과 불가
      }
    }
    spots.jail = findTiles("J");
    spots.pad = findTiles("R");
    spots.police = findTiles("P");
    spots.release = findTiles(":");
    spots.lobby = findTiles(":");
    const jc = centerOf(spots.jail);
    spots.thief = findTiles(".,f").filter(function (t) {
      return Math.abs(t.x - jc.x) + Math.abs(t.y - jc.y) > 14;
    });
  } else {
    mapMode = "none";
    return;
  }

  for (const t of spots.jail) jailKeys[key(t.x, t.y)] = true;
  for (const t of spots.pad) padKeys[key(t.x, t.y)] = true;

  if (mapMode === "custom") {
    const jc = centerOf(spots.jail);
    const far = Math.max(6, Math.floor((Map.width + Map.height) / 6));
    if (!spots.thief.length) {
      // 도둑 출발 영역이 없으면: 감옥에서 먼, 막히지 않은 칸
      for (let y = 0; y < Map.height; y++) {
        for (let x = 0; x < Map.width; x++) {
          if (jailKeys[key(x, y)] || isBlocked(x, y)) continue;
          if (Math.abs(x - jc.x) + Math.abs(y - jc.y) > far) spots.thief.push({ x: x, y: y });
        }
      }
    }
    if (!spots.release.length) {
      // 풀려남 영역이 없으면: 구출 발판 주변 3칸 이내의 빈 칸
      for (const pad of spots.pad) {
        for (let dy = -3; dy <= 3; dy++) {
          for (let dx = -3; dx <= 3; dx++) {
            const x = pad.x + dx;
            const y = pad.y + dy;
            if (!jailKeys[key(x, y)] && !padKeys[key(x, y)] && !isBlocked(x, y)) spots.release.push({ x: x, y: y });
          }
        }
      }
    }
  }
}

/** 게임을 시작할 수 있는 맵인지 확인하고, 아니면 무엇이 빠졌는지 알려 줘요 */
function mapProblems() {
  if (mapMode === "none") {
    return "맵 설정이 필요해요. 지정영역 '감옥', '구출', '경찰출발'을 만들어 주세요. (기본 맵을 쓰려면 맵 크기를 " +
      (MAP_ROWS.length ? MAP_ROWS[0].length + "x" + MAP_ROWS.length : "?") + "로 맞춰 주세요)";
  }
  const missing = [];
  if (!spots.jail.length) missing.push("감옥");
  if (!spots.pad.length) missing.push("구출");
  if (!spots.police.length) missing.push("경찰출발");
  if (!spots.thief.length) missing.push("도둑출발");
  if (!spots.release.length) missing.push("풀려남");
  return missing.length ? "지정영역이 필요해요: " + missing.join(", ") : "";
}

// ---------------------------------------------------------------- 스프라이트 (48x64, 가로 7칸)
//   0~4 아래 걷기 / 5~9 왼쪽 / 10~14 오른쪽 / 15~19 위
// 기본 동작(걷기, 서 있기, 점프)만 써요. 서 있을 때는 한 장면으로 멈춰 있어요.
// ZEP의 춤(0 키), 앉기, 찌르기 동작도 서 있는 모습으로 바꿔서 이상한 손동작이 나오지 않게 했어요.
function characterAnims() {
  const stand = { down: [0], left: [5], right: [10], up: [15] };
  return {
    down: [0, 1, 2, 3, 4],
    left: [5, 6, 7, 8, 9],
    right: [10, 11, 12, 13, 14],
    up: [15, 16, 17, 18, 19],
    down_idle: stand.down,
    left_idle: stand.left,
    right_idle: stand.right,
    up_idle: stand.up,
    down_jump: stand.down,
    left_jump: stand.left,
    right_jump: stand.right,
    up_jump: stand.up,
    down_sit: stand.down,
    left_sit: stand.left,
    right_sit: stand.right,
    up_sit: stand.up,
    down_attack: stand.down,
    left_attack: stand.left,
    right_attack: stand.right,
    up_attack: stand.up,
    dance: stand.down,
  };
}

const SPRITE_POLICE = App.loadSpritesheet("police.png", 48, 64, characterAnims(), 10);
const SPRITE_THIEF = App.loadSpritesheet("thief.png", 48, 64, characterAnims(), 10);

// ---------------------------------------------------------------- 게임 상태
let phase = "lobby"; // lobby | countdown | playing | ended
let phaseTimer = 0; // 현재 단계가 시작된 뒤 지난 초
let roundMinutes = DEFAULT_MINUTES;
let policeSetting = 0; // 0이면 자동 (약 1/4)
let gameTime = 0; // 앱이 켜진 뒤 지난 초
let hudTimer = 0;
let checkTimer = 0;
let lastRescueAt = -10;
let zoom = DEFAULT_ZOOM;
let vision = DEFAULT_VISION;

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = arr[i];
    arr[i] = arr[j];
    arr[j] = t;
  }
  return arr;
}

function tagOf(p) {
  if (!p.tag) p.tag = {};
  const t = p.tag;
  if (t.role === undefined) {
    t.role = "none"; // none | police | thief
    t.jailed = false;
    t.protectedUntil = 0;
    t.catches = 0;
    t.rescues = 0;
    t.spectator = false;
  }
  return t;
}

function allPlayers() {
  const list = [];
  for (const p of App.players) list.push(p);
  return list;
}

function counts() {
  let police = 0;
  let thieves = 0;
  let jailed = 0;
  for (const p of App.players) {
    const t = tagOf(p);
    if (t.role === "police") police++;
    if (t.role === "thief") {
      thieves++;
      if (t.jailed) jailed++;
    }
  }
  return { police: police, thieves: thieves, jailed: jailed, free: thieves - jailed };
}

// ---------------------------------------------------------------- 캐릭터 모습
function applyLook(p) {
  const t = tagOf(p);
  if (t.role === "police") {
    p.sprite = SPRITE_POLICE;
    p.title = "👮 경찰";
    p.titleColor = 0x4d8dff;
  } else if (t.role === "thief") {
    p.sprite = SPRITE_THIEF;
    if (t.jailed) {
      p.title = "🔒 감옥";
      p.titleColor = 0x9aa0ad;
    } else {
      p.title = gameTime < t.protectedUntil ? "⭐ 무적" : "🏃 도둑";
      p.titleColor = 0xff9a3c;
    }
  } else {
    p.sprite = null; // 대기 중에는 ZEP 기본 아바타
    p.title = t.spectator ? "관전" : null;
  }
  // 게임 중 관전자(늦게 온 학생, 관전 모드 선생님)는 다른 사람에게 안 보여요
  p.hidden = phase !== "lobby" && t.role === "none";
  applyVision(p);
  p.sendUpdated();
}

/** 시야: 게임 중 경찰/도둑은 화면을 확대하고 주변을 어둡게 (스포트라이트) */
function applyVision(p) {
  const t = tagOf(p);
  const inGame = phase === "countdown" || phase === "playing";
  if (inGame && t.role !== "none") {
    p.displayRatio = zoom;
    p.cameraEffect = vision > 0 ? 1 : 0; // 1 = SPOTLIGHT
    p.cameraEffectParam1 = vision;
    p.enableFreeView = false; // '둘러보기'로 맵을 훔쳐보지 못하게
  } else {
    p.displayRatio = inGame ? SPECTATOR_ZOOM : 1;
    p.cameraEffect = 0;
    p.enableFreeView = null; // 맵 설정을 따름
  }
}

function setSpeed(p) {
  const t = tagOf(p);
  if (t.role === "police") p.moveSpeed = phase === "countdown" ? 0 : POLICE_SPEED;
  else if (t.role === "thief") p.moveSpeed = t.jailed ? JAILED_SPEED : THIEF_SPEED;
  else p.moveSpeed = THIEF_SPEED;
  p.sendUpdated();
}

// ---------------------------------------------------------------- 상단 정보창 (위젯)
function ensureHud(p) {
  const t = tagOf(p);
  if (!t.hud) t.hud = p.showWidget("hud.html", "top", 420, 70);
}

function updateHud(p) {
  const t = tagOf(p);
  if (!t.hud) return;
  const c = counts();
  let timeText = "대기실";
  if (phase === "countdown") timeText = "준비 " + Math.max(0, Math.ceil(COUNTDOWN_SECONDS - phaseTimer));
  if (phase === "playing") timeText = formatTime(roundMinutes * 60 - phaseTimer);
  if (phase === "ended") timeText = "끝";
  let role = "대기";
  if (t.role === "police") role = "경찰";
  if (t.role === "thief") role = t.jailed ? "감옥" : "도둑";
  if (phase !== "lobby" && t.role === "none") role = "관전";
  const msg = {
    role: role,
    time: timeText,
    urgent: phase === "playing" && roundMinutes * 60 - phaseTimer <= 30,
    police: c.police,
    free: c.free,
    thieves: c.thieves,
    jailed: c.jailed,
    total: App.playerCount,
    lobby: phase === "lobby",
  };
  // 내용이 바뀌었을 때만 보내요 (33명 x 초당 2번이라도 부담 없게)
  const hudKey = JSON.stringify(msg);
  if (hudKey === t.lastHud) return;
  t.lastHud = hudKey;
  t.hud.sendMessage(msg);
}

function formatTime(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m + ":" + (r < 10 ? "0" : "") + r;
}

// ---------------------------------------------------------------- 라운드 진행
function startRound(by) {
  const problem = mapProblems();
  if (problem) {
    by.sendMessage("⚠️ " + problem, 0xff7070);
    return;
  }
  const players = allPlayers().filter(function (p) {
    return !tagOf(p).spectator;
  });
  if (players.length < 2) {
    by.showCenterLabel("2명 이상 있어야 시작할 수 있어요.");
    return;
  }
  const auto = Math.max(1, Math.round(players.length / 4));
  const policeCount = Math.min(players.length - 1, policeSetting || auto);
  shuffle(players);
  const policeSpots = shuffle(spots.police.slice());
  const thiefSpots = shuffle(spots.thief.slice());

  for (const p of App.players) {
    const t = tagOf(p);
    t.role = "none";
    t.jailed = false;
    t.protectedUntil = 0;
    t.catches = 0;
    t.rescues = 0;
  }
  players.forEach(function (p, i) {
    const t = tagOf(p);
    t.role = i < policeCount ? "police" : "thief";
    const spot = t.role === "police" ? policeSpots[i % policeSpots.length] : thiefSpots[i % thiefSpots.length];
    p.spawnAt(spot.x, spot.y);
  });

  setPhase("countdown");
  for (const p of App.players) {
    const t = tagOf(p);
    applyLook(p);
    setSpeed(p);
    if (t.role === "police") p.showCenterLabel("👮 당신은 경찰! 5초 뒤에 출발해요. 도둑에게 닿으면 잡혀요!", 0xffffff, 0x1f4fbf, 0, 5000);
    if (t.role === "thief") p.showCenterLabel("🏃 당신은 도둑! 경찰이 출발하기 전에 도망가세요!", 0xffffff, 0xc4600f, 0, 5000);
  }
  App.sayToAll("🚔 경찰과 도둑 시작! 경찰 " + policeCount + "명, 도둑 " + (players.length - policeCount) + "명, " + roundMinutes + "분", 0xffd633);
}

function setPhase(next) {
  phase = next;
  phaseTimer = 0;
}

function endRound(winner, reason) {
  setPhase("ended");
  let topCop = null;
  let topThief = null;
  for (const p of App.players) {
    const t = tagOf(p);
    if (t.role === "police" && t.catches > 0 && (!topCop || t.catches > tagOf(topCop).catches)) topCop = p;
    if (t.role === "thief" && t.rescues > 0 && (!topThief || t.rescues > tagOf(topThief).rescues)) topThief = p;
    p.moveSpeed = 0;
    applyVision(p); // 결과 발표 때는 시야 제한을 풀어요
    p.sendUpdated();
  }
  let text = (winner === "police" ? "👮 경찰 승리!" : "🏃 도둑 승리!") + "\n" + reason;
  if (topCop) text += "\n🚨 최고의 경찰: " + topCop.name + " (" + tagOf(topCop).catches + "명 체포)";
  if (topThief) text += "\n🔓 구출왕: " + topThief.name + " (" + tagOf(topThief).rescues + "번 구출)";
  App.showCenterLabel(text, 0xffffff, 0x000000, 0, 8000);
  App.sayToAll(text.split("\n").join(" / "), 0xffd633);
  App.runLater(function () {
    if (phase === "ended") backToLobby();
  }, 8);
}

function backToLobby() {
  setPhase("lobby");
  for (const p of App.players) {
    const t = tagOf(p);
    if (t.jailed || t.role !== "none") {
      const spot = pick(spots.lobby.length ? spots.lobby : spots.release);
      if (spot) p.spawnAt(spot.x, spot.y);
    }
    t.role = "none";
    t.jailed = false;
    t.protectedUntil = 0;
    applyLook(p);
    setSpeed(p);
  }
}

function jail(cop, thief) {
  const t = tagOf(thief);
  t.jailed = true;
  tagOf(cop).catches++;
  const spot = pick(spots.jail);
  thief.spawnAt(spot.x, spot.y);
  applyLook(thief);
  setSpeed(thief);
  thief.showCenterLabel("😵 잡혔어요! 친구가 노란 구출 발판을 밟아 줄 때까지 기다려요", 0xffffff, 0xb83232, 0, 3000);
  cop.showCenterLabel("🚨 " + thief.name + " 체포!", 0xffffff, 0x1f4fbf, 0, 1500);
  App.sayToAll("🚨 " + cop.name + " 경찰이 " + thief.name + "을(를) 잡았어요!", 0xff7070);
  checkWin();
}

function rescueAll(rescuer) {
  let freed = 0;
  for (const p of App.players) {
    const t = tagOf(p);
    if (t.role !== "thief" || !t.jailed) continue;
    t.jailed = false;
    t.protectedUntil = gameTime + PROTECT_SECONDS;
    const spot = pick(spots.release);
    p.spawnAt(spot.x, spot.y);
    applyLook(p);
    setSpeed(p);
    p.showCenterLabel("🔓 풀려났어요! 3초 동안은 잡히지 않아요", 0xffffff, 0x2f9d55, 0, 2000);
    freed++;
  }
  if (freed > 0) {
    tagOf(rescuer).rescues++;
    lastRescueAt = gameTime;
    App.sayToAll("🔓 " + rescuer.name + "이(가) " + freed + "명을 구출했어요!", 0x7dff9a);
  }
}

function checkWin() {
  if (phase !== "playing" && phase !== "countdown") return;
  const c = counts();
  if (c.police === 0) return endRound("thief", "경찰이 모두 나갔어요");
  if (c.thieves === 0) return endRound("police", "도둑이 모두 나갔어요");
  if (phase === "playing" && c.free === 0) return endRound("police", "도둑을 모두 잡았어요!");
}

function isFreeThief(p) {
  const t = tagOf(p);
  return t.role === "thief" && !t.jailed;
}

function tryCatch(a, b) {
  if (phase !== "playing") return;
  let cop = null;
  let thief = null;
  if (tagOf(a).role === "police" && isFreeThief(b)) {
    cop = a;
    thief = b;
  } else if (tagOf(b).role === "police" && isFreeThief(a)) {
    cop = b;
    thief = a;
  }
  if (!cop || !thief) return;
  if (gameTime < tagOf(thief).protectedUntil) return;
  jail(cop, thief);
}

// ---------------------------------------------------------------- 이벤트
App.onInit.Add(function () {
  setupMap();
});

App.onStart.Add(function () {
  const problem = mapProblems();
  if (problem) App.sayToAll("⚠️ 경찰과 도둑: " + problem, 0xff7070);
  else App.sayToAll("✅ 경찰과 도둑 준비 완료 (" + (mapMode === "builtin" ? "기본 맵" : "직접 만든 맵") + ")", 0x7dff9a);
});

App.onJoinPlayer.Add(function (p) {
  const t = tagOf(p);
  t.role = "none";
  // 대기실 위치에서 시작 (기본 맵: 광장 / 직접 만든 맵: '대기실' 지정영역이 있으면 그곳)
  const spot = pick(spots.lobby);
  if (spot) p.spawnAt(spot.x, spot.y);
  ensureHud(p);
  // 게임 도중에 들어오면 다음 판까지 관전
  applyLook(p);
  setSpeed(p);
  if (phase === "lobby") {
    p.showCenterLabel("경찰과 도둑 대기실이에요. 선생님이 시작할 때까지 자유롭게 돌아다녀요!", 0xffffff, 0x000000, 0, 4000);
  } else {
    p.showCenterLabel("게임이 진행 중이에요. 다음 판부터 참여할 수 있어요.", 0xffffff, 0x000000, 0, 4000);
  }
  if (p.role >= MANAGER_ROLE) {
    p.sendMessage("🛠 명령어: !시작, !종료, !시간 3, !경찰 8, !시야 260, !줌 1.6, !관전, !도움", 0xffd633);
    const problem = mapProblems();
    if (problem) p.sendMessage("⚠️ " + problem, 0xff7070);
  }
  updateHud(p);
});

App.onLeavePlayer.Add(function (p) {
  const t = tagOf(p);
  if (t.hud) {
    t.hud.destroy();
    t.hud = null;
  }
  // 나간 사람은 App.players에서 빠진 뒤 다시 계산
  App.runLater(checkWin, 0.1);
});

// 터치하면 잡혀요: 플레이어끼리 부딪힐 때
App.onPlayerTouched.Add(function (sender, target, x, y) {
  tryCatch(sender, target);
});

// 선생님 명령어 (채팅창에 입력, '!'로 시작하면 채팅창에 보이지 않아요)
App.onSay.Add(function (p, text) {
  if (!text || text.charAt(0) !== "!") return;
  const parts = text.trim().split(/\s+/);
  const cmd = parts[0];
  const num = parseInt(parts[1], 10);

  if (cmd === "!도움") {
    p.sendMessage("🛠 !시작 [분] 게임 시작 / !종료 지금 끝내기 / !시간 N 라운드 시간(분) / !경찰 N 경찰 수(0=자동) / !시야 N 밝은 원 크기(0=끔) / !줌 N 화면 확대(1=보통) / !관전 나는 빠지기", 0xffd633);
    return;
  }
  if (cmd === "!관전") {
    if (phase !== "lobby") return p.sendMessage("관전 설정은 대기실에서만 바꿀 수 있어요.");
    const t = tagOf(p);
    t.spectator = !t.spectator;
    applyLook(p);
    p.sendMessage(t.spectator ? "👀 다음 판부터 관전해요 (게임 중엔 보이지 않아요)." : "🎮 다음 판부터 참여해요.");
    return;
  }
  if (p.role < MANAGER_ROLE) {
    p.sendMessage("이 명령어는 선생님(편집자 이상 권한)만 쓸 수 있어요.");
    return;
  }
  if (cmd === "!시작") {
    if (phase === "countdown" || phase === "playing") return p.sendMessage("이미 게임 중이에요. 먼저 !종료 하세요.");
    if (num >= 1 && num <= 10) roundMinutes = num;
    startRound(p);
  } else if (cmd === "!종료") {
    if (phase === "lobby") return;
    App.showCenterLabel("선생님이 게임을 끝냈어요", 0xffffff, 0x000000, 0, 2000);
    backToLobby();
  } else if (cmd === "!시간") {
    if (num >= 1 && num <= 10) {
      roundMinutes = num;
      p.sendMessage("⏱ 라운드 시간: " + num + "분");
    }
  } else if (cmd === "!시야") {
    if (num >= 0 && num <= 2000) {
      vision = num;
      for (const q of App.players) applyLook(q);
      p.sendMessage("🔦 시야: " + (num === 0 ? "끔" : num) + " (게임 중 경찰/도둑에게 적용)");
    }
  } else if (cmd === "!줌") {
    const z = parseFloat(parts[1]);
    if (z >= 0.5 && z <= 4) {
      zoom = z;
      for (const q of App.players) applyLook(q);
      p.sendMessage("🔍 화면 확대: " + z + " (게임 중 경찰/도둑에게 적용)");
    }
  } else if (cmd === "!경찰") {
    if (num >= 0 && num <= 20) {
      policeSetting = num;
      p.sendMessage("👮 경찰 수: " + (num === 0 ? "자동 (약 1/4)" : num + "명"));
    }
  }
});

App.onUpdate.Add(function (dt) {
  gameTime += dt;
  phaseTimer += dt;
  hudTimer += dt;
  checkTimer += dt;

  if (phase === "countdown" && phaseTimer >= COUNTDOWN_SECONDS) {
    setPhase("playing");
    for (const p of App.players) setSpeed(p);
    App.showCenterLabel("🚨 경찰 출발!", 0xffffff, 0x1f4fbf, 0, 1500);
  }

  if (phase === "playing") {
    if (phaseTimer >= roundMinutes * 60) {
      endRound("thief", "시간이 끝날 때까지 살아남았어요!");
    } else if (checkTimer >= 0.1) {
      checkTimer = 0;
      tick();
    }
  }

  if (hudTimer >= 0.5) {
    hudTimer = 0;
    for (const p of App.players) {
      ensureHud(p);
      updateHud(p);
    }
  }
});

/** 0.1초마다: 같은 칸 잡기(터치 보완), 구출 발판, 감옥 탈출 방지, 무적 해제 */
function tick() {
  const players = allPlayers();
  const cops = [];
  const thieves = [];
  for (const p of players) {
    const t = tagOf(p);
    if (t.role === "police") cops.push(p);
    if (t.role === "thief") thieves.push(p);
  }

  for (const th of thieves) {
    const t = tagOf(th);
    if (t.jailed) {
      // 감옥 밖으로 나가 있으면 다시 감옥으로 (벽 설정이 빠졌을 때 대비)
      if (!jailKeys[key(th.tileX, th.tileY)]) {
        const spot = pick(spots.jail);
        th.spawnAt(spot.x, spot.y);
      }
      continue;
    }
    if (t.protectedUntil && gameTime >= t.protectedUntil) {
      t.protectedUntil = 0;
      applyLook(th);
    }
    // 같은 칸에 겹친 경우도 잡힌 것으로 처리
    for (const cop of cops) {
      if (cop.tileX === th.tileX && cop.tileY === th.tileY) {
        tryCatch(cop, th);
        break;
      }
    }
    // 구출 발판
    if (!t.jailed && padKeys[key(th.tileX, th.tileY)] && gameTime - lastRescueAt > 1) {
      if (counts().jailed > 0) rescueAll(th);
    }
  }
}
