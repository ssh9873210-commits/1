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
const AUTO_WALLS = true; // 맵 글자 그림대로 '통과 불가' 타일을 자동으로 깔아요
const MANAGER_ROLE = 1000; // 이 권한 이상만 명령어 사용 (편집자 1000, 스태프 2000, 관리자 3000, 소유자 3001)

// ---------------------------------------------------------------- 맵 (빌드할 때 채워져요)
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

function tileAt(x, y) {
  if (y < 0 || y >= MAP_ROWS.length || x < 0 || x >= MAP_ROWS[0].length) return "X";
  return MAP_ROWS[y][x];
}

function findTiles(chars) {
  const out = [];
  for (let y = 0; y < MAP_ROWS.length; y++) {
    for (let x = 0; x < MAP_ROWS[y].length; x++) {
      if (chars.indexOf(MAP_ROWS[y][x]) >= 0) out.push({ x: x, y: y });
    }
  }
  return out;
}

const JAIL_TILES = findTiles("J");
const POLICE_TILES = findTiles("P");
const PLAZA_TILES = findTiles(":");
const JAIL_CENTER = (function () {
  let sx = 0;
  let sy = 0;
  for (const t of JAIL_TILES) {
    sx += t.x;
    sy += t.y;
  }
  return { x: sx / JAIL_TILES.length, y: sy / JAIL_TILES.length };
})();
// 도둑은 감옥에서 멀리 떨어진 곳에서 출발해요
const THIEF_TILES = findTiles(".,f").filter(function (t) {
  return Math.abs(t.x - JAIL_CENTER.x) + Math.abs(t.y - JAIL_CENTER.y) > 14;
});

// ---------------------------------------------------------------- 스프라이트 (48x64, 가로 7칸)
//   0~4 아래 걷기 / 5~9 왼쪽 / 10~14 오른쪽 / 15~19 위 / 20~27 정면 대기
//   32 오른쪽 서기 / 33 뒤로 서기 / 35~37 인사 / 38 놀람 / 39~40 풀 죽음
function characterAnims() {
  return {
    down: [0, 1, 2, 3, 4],
    left: [5, 6, 7, 8, 9],
    right: [10, 11, 12, 13, 14],
    up: [15, 16, 17, 18, 19],
    down_idle: [20, 20, 21, 21, 22, 22, 23, 23, 24, 24, 25, 25, 26, 26, 27, 27],
    left_idle: [5],
    right_idle: [32],
    up_idle: [33],
    dance: [35, 36, 37, 36],
  };
}
function sameFrames(frames) {
  return {
    down: frames, left: frames, right: frames, up: frames,
    down_idle: frames, left_idle: frames, right_idle: frames, up_idle: frames,
  };
}

const SPRITE_POLICE = App.loadSpritesheet("police.png", 48, 64, characterAnims(), 10);
const SPRITE_THIEF = App.loadSpritesheet("thief.png", 48, 64, characterAnims(), 10);
const SPRITE_JAILED = App.loadSpritesheet("thief.png", 48, 64, sameFrames([39, 39, 40, 40]), 3);
const SPRITE_POLICE_WAVE = App.loadSpritesheet("police.png", 48, 64, sameFrames([35, 36, 37, 36]), 6);
const SPRITE_THIEF_WAVE = App.loadSpritesheet("thief.png", 48, 64, sameFrames([35, 36, 37, 36]), 6);

// ---------------------------------------------------------------- 게임 상태
let phase = "lobby"; // lobby | countdown | playing | ended
let phaseTimer = 0; // 현재 단계가 시작된 뒤 지난 초
let roundMinutes = DEFAULT_MINUTES;
let policeSetting = 0; // 0이면 자동 (약 1/4)
let gameTime = 0; // 앱이 켜진 뒤 지난 초
let hudTimer = 0;
let checkTimer = 0;
let lastRescueAt = -10;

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
    t.waveUntil = 0;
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
  const waving = gameTime < t.waveUntil;
  if (t.role === "police") {
    p.sprite = waving ? SPRITE_POLICE_WAVE : SPRITE_POLICE;
    p.title = "👮 경찰";
    p.titleColor = 0x4d8dff;
  } else if (t.role === "thief") {
    if (t.jailed) {
      p.sprite = SPRITE_JAILED;
      p.title = "🔒 감옥";
      p.titleColor = 0x9aa0ad;
    } else {
      p.sprite = waving ? SPRITE_THIEF_WAVE : SPRITE_THIEF;
      p.title = gameTime < t.protectedUntil ? "⭐ 무적" : "🏃 도둑";
      p.titleColor = 0xff9a3c;
    }
  } else {
    p.sprite = null; // 대기 중에는 ZEP 기본 아바타
    p.title = t.spectator ? "관전" : null;
  }
  // 게임 중 관전자(늦게 온 학생, 관전 모드 선생님)는 다른 사람에게 안 보여요
  p.hidden = phase !== "lobby" && t.role === "none";
  p.sendUpdated();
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
  const key = JSON.stringify(msg);
  if (key === t.lastHud) return;
  t.lastHud = key;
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
  const policeSpots = shuffle(POLICE_TILES.slice());
  const thiefSpots = shuffle(THIEF_TILES.slice());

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
      const spot = pick(PLAZA_TILES);
      p.spawnAt(spot.x, spot.y);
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
  const spot = pick(JAIL_TILES);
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
    const spot = pick(PLAZA_TILES);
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
  if (AUTO_WALLS && MAP_ROWS.length) {
    for (let y = 0; y < MAP_ROWS.length; y++) {
      for (let x = 0; x < MAP_ROWS[y].length; x++) {
        if (SOLID.indexOf(MAP_ROWS[y][x]) >= 0) Map.putTileEffect(x, y, 1); // 1 = 통과 불가 (TileEffectType.IMPASSABLE)
      }
    }
  }
});

App.onStart.Add(function () {
  if (MAP_ROWS.length && (Map.width !== MAP_ROWS[0].length || Map.height !== MAP_ROWS.length)) {
    App.sayToAll(
      "⚠️ 맵 크기가 " + Map.width + "x" + Map.height + "이에요. 이 앱은 " + MAP_ROWS[0].length + "x" + MAP_ROWS.length + " 맵에 맞춰져 있어요.",
      0xff7070,
    );
  }
});

App.onJoinPlayer.Add(function (p) {
  const t = tagOf(p);
  t.role = "none";
  // 광장에서 시작 (맵에 출발 지점을 따로 안 정해도 돼요)
  const spot = pick(PLAZA_TILES);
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
  if (p.role >= MANAGER_ROLE) p.sendMessage("🛠 명령어: !시작, !종료, !시간 3, !경찰 8 (0=자동), !관전, !도움", 0xffd633);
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

// 인사 (E 키)
App.addOnKeyDown(69, function (p) {
  const t = tagOf(p);
  if (t.jailed || t.role === "none" || gameTime < t.waveUntil) return;
  t.waveUntil = gameTime + 1.5;
  applyLook(p);
  App.runLater(function () {
    applyLook(p);
  }, 1.6);
});

// 선생님 명령어 (채팅창에 입력, '!'로 시작하면 채팅창에 보이지 않아요)
App.onSay.Add(function (p, text) {
  if (!text || text.charAt(0) !== "!") return;
  const parts = text.trim().split(/\s+/);
  const cmd = parts[0];
  const num = parseInt(parts[1], 10);

  if (cmd === "!도움") {
    p.sendMessage("🛠 !시작 [분] 게임 시작 / !종료 지금 끝내기 / !시간 N 라운드 시간(분) / !경찰 N 경찰 수(0=자동) / !관전 나는 빠지기", 0xffd633);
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
      if (tileAt(th.tileX, th.tileY) !== "J") {
        const spot = pick(JAIL_TILES);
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
    if (!t.jailed && tileAt(th.tileX, th.tileY) === "R" && gameTime - lastRescueAt > 1) {
      if (counts().jailed > 0) rescueAll(th);
    }
  }
}
