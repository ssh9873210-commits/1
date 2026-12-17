// =====================================================================
//  경찰과 도둑 - ZEP 스크립트 앱 (일반 앱)
//  이 파일은 원본이에요. `npm run zep:build`가 맵 데이터를 넣어서 main.js로 만들어요.
// =====================================================================

// ---------------------------------------------------------------- 설정
const DEFAULT_MINUTES = 3; // 라운드 시간 (분)
const COUNTDOWN_SECONDS = 5; // 시작 후 경찰이 못 움직이는 시간
const PROTECT_SECONDS = 3; // 구출된 도둑이 잡히지 않는 시간
const POLICE_SPEED = 100; // 경찰 속도 (ZEP 기본 80)
const THIEF_SPEED = 90; // 도둑은 경찰의 90%
const JAILED_SPEED = 45; // 감옥 안에서는 천천히
const ITEM_PICK_SECONDS = 20; // 게임 시작 전 아이템 고르는 시간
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
  curfew: ["통행금지", "curfew"], // 선택: 통행금지 아이템이 막는 길목 (없으면 좁은 길목을 자동으로 찾아요)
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

// ---------------------------------------------------------------- 준비된 맵 (zep/maps/*.txt, 빌드할 때 채워져요)
// 맵 크기가 같으면 벽('#')을 자동으로 깔고, 지정영역이 없을 때는 글자로 표시된 영역을 써요.
//   # 통과 불가  J 감옥 안  R 구출  P 경찰출발  T 도둑출발  L 대기실  C 통행금지 길목
const PRESETS = [{"name":"city-100","rows":["#########################################################......############....#############.....###","###########################..############################......############.....#############..#####","#####################..#.##...##.##########..###########......T###########TTTTT##############T######","##...#############.......#.......######...#.#############.....T###########TTTTTT###########TTTTT####","##....#############..............######.....#############.....T###########TTTTTT##############TT####","#.....###############............######.....#############.....T############TTTT################T####","#....###############......###....##.##......#############.....T############TTTT################T####","##..###################...#.#...............#############.....T############TTTT################T####","#.....###############............#.####.....#############.....T#############TTT################T####","##...##################..#.......##..##....###############....T#############TT#################T####","##...#################...#.......#...#......#############.....T###########TTTTT################T####","#....#################...#...........#........................TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT####","##...#####.##########................#........................TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT....","##...#####.####.#####................#........................TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT#...","##...#..................................................#.....T####TTTTTTT##TTT###T##T##TTTTTTTT####","##..###..........#.............##.##........####.####..##.....T########TTTT#TTT#####TTT#TTTTTTTT####","#.......#........#.......#######..#####.....#########...#.....T###############T#######T#TTTTT#TT####","##..PPPP###PPPP###PPP...########..#####.....#############.....T#########################TTTTT##T####","##..PPPPPPPPPPPPPPPPP....#######..#####.....#############.....T#########################TTTTT#TT####","##..PPPPPPPPPPPPPPPPP....#######..#####....###############....T##########################TTTTTTT####","##..PPPPPPPPPPPPPPPPP....#######...#####...##############.....T##########################TTTT#TT####","##..PPPPPPPPPPPPPPPPP....#######..#####.....#############.....TTTT#######TTTTTTT########TTTTT#T#####","#...PPPPPPPPPPPPPPPPP....########..####.....#############.....TT############TTT#########TTTTT#######","##..PPPPPPPPPPPPPPPPP....########.#####.....#############.....T##############TT#########TTTTT#######","##..PPPPPPPPPPPPPPPPP...###############.....#############......##############..#########.....#######","##......................###############.....#############......##############..#########.....#######","##.......................##############.....#############.......#############..##########....#######","##.......................##############.....##########.##.......#############.#######.##....########","..............................................C......C..............###.#.C.................#.......","..............................................C......C....................C.........................","..............................................C......C....................C.........................",".................#.##########........###......C......#####................##................####....","####...........##############......#####....##C......##########.####.......#####.##.....############","####...........##############......#####....##C#.....##########.#..#.......#####.#.....#############","#########CCCCCC##############CCCCCC#####....####.....############CCCCCCCCCC########....#############","######.##......##############......#####....###.....################.......########....#############","######.#.......##############......#####....###.....################.......########....#############","#####..#.......##############.....######....###......###############.......########...##############","#####..##......##############......#####....###......####.##########.......########...##############","######.#.......##############.........#..............##.........####...........#..........#.....####","######.........#####...............####..........RR.............####...........####.............####","######.........#####.########......####.........................####.......########...........######","#####..........#####.########......####....##############....#######.......#########..#..###########","#########......##############......#####...##############....#######.......########...##############","#########....#.##############......#####...#JJJJJJJJJJJJ#....#######.......########...##############","#########....################......#####...#JJJJJJJJJJJJ#....#######.....###########..##############","#########.....###############......#####...#JJJJJJJJJJJJ#....#######.....#.##########.##############","....#..........C............C......C.......#JJJJJJJJJJJJ#..................C...............#........","...............C............C......C.......#JJJJJJJJJJJJ#..................C........................","...............C............C......C.......#JJJJJJJJJJJJ#..................C........................","...............C............C......C.......#JJJJJJJJJJJJ#......##.#........C........................","...............C#...........C......C###....##############.....#####........C######..........###.####","...............C#......###.#C......####....##############.....######.......#######.........####.####",".#####.#####..###############CCCCCC####....##############....#######CCCCCCC######..........#########",".###########.###############.......####......................#######.......#######..##.....#########","#############################......########......RR..........#######.......#######.###.....#########","#############################......############..............#######.......############..###########","#####################.######.......############.......######..######.......############....#########","##################.....######......############.......######..######......#############....#########","####################...######......############.......######...#####.......############.....###.####","####T#####TT#####T###TT.###........############......#######..######......#############.........####","...TT#TT###T#####T##TTT............####.#######......#######..#######......############.........####","...TTTTTTTTTTTTTTTTTTTT..##........#..........C......C..............C......C........................","..##T#T#T#TTTT##TTT##TT..##...................C......C..............C......C........................","####T#####TT##########T..##...................C......C..............C......C........................","##########TT##########T..##...................C......C..............C......C........................","#######TTTTT#######TTTT..##.............###.##C......C......#########......C.########.####...##.....","#######TTTTT#######TTTT..###............###.#CCCCCCCC################......C##############...##.....","#########TTT#########TT..LL##LLLLLLLLLLLL##LLLC......################TTTTTTC##############TTT##T....","##########TT#########TT..L###LL##LLLLLLLL####LC......################TTTTTT################TT##T..#.","##########TTT########TT..###LLL###LLLLLLL#LL#LC......################TTTT##################T########","##########TT########TTT..L#L#LL##LLLLLLLLLLL#LC......################TTTTT#################T########","##########TT#######TTTT..LLL#LL#LLLLLLLLL##LLL#......##########T######TTTT################TT########","##########TT#######TTTT..LL###LLLLLLLLLLL##LL##......##########T######TTTT################TT########","##########TT#######TTTT..LL##LLLLLLLLLLLLLLLL##......##########T#TT###TTT#####TT##########TT########","##########TT#######TTTT..LLLLLLLLLLLL#LLLLLLLL#......##########TTTTT##TTTT###TTTTTTTTTT#TTT#########","##########TT####T#####T..LLLLLLLLLLLL##L##LLL##.......#######TTTTTTTTTTTTTTTTTTTTTTTTTTTTTT#########","##.TTTTTTTTTTTTTTTTTTTT..LLLLLLLLLLLLLLL##L####.......########TTTTTTTTTTT###TTTTTTTTTTTTTT##########","##.TTTTTTTTTTTTTTTTTTTT..##LLLLLLLLLLLLLLLLLLL........#########TT############TTTTTTTTTTTTT##########","####TT##T####TT######TT..##L##LLLLLLLLLLLLLLL##.......########TTT############TTTTTTTTTTTTT##########","####TT#TT####TT######TT..##L#LLLLLLLLLLLLLLLL##.......########TT#############TTTTT#######T##########","###TTT#T#####TT#####TTT..#####LLLLLLLLLLLLLL##........########TTT############TTT#########T##########","###TTTTT#####TTT#####TT..##LLLLLLLLLLLLLLLL###........########TTT#############TT#########T##########","#..TTT#T#####TTT######T..LLLLLLLLLLLLLLLLLLLLL........########TTT#############TT#########T##########","##.TTT#######TT#######T...............................#.T#TTT#T##############TTT########TTTT########","##.TTT###T###TT######TT.................................TTTTTTTTTTTTTTTT#TTT#TTT#########TT###T#####","####TTTTTTTTTTTTTT####T.................................TTTTTTTTTTTTTTTTTTTTTTTTTTT######TTTTTT#####","####TTTTT###TTTTT#######.########.###...##.###..........TTTTTTTTTTTTTTTTTTTTTTTTTTT######TTTTTT#.#.#","####TT##T####TT##################..###..######..........TTTTTTTTTTTTTTTTTTTT#####TT######TTTTTTT...#","####TT#######TT###################.###..######........#.TTTT#TTTTTTTTTTTTTTT#####TTTTTTTTTTTTTTT#...","####TTT######TT########################.######........###TT##TTTTT##TTTTTTTT#####TTT######TT########","###TTTT######TT#######################..#######......###TTTTTTTTTT####TTT########TTT######TTTTTT..##","##.TTT#######TT#######################..#######.......#.T####TTTTTT####T#########TTT#####TTTTT#T..##","##.TTT###T###TT####T#######.######.###.......#........#.T####TTTTTTT#TTT######TTTTTTTTTTTT#TTT#T..##","###TTTTTTTTTTTTTTTTTTTT.###...#.#...#.........#.......##T####TTT#######TTTTTTTTTTTTTTTTTT###T##T...#","##.TTTTTTTTTTTTTTTTTTTT...................##..#.......##TTTTTTTTT########TTT##TTTT#TTTTTT###T#TT...#","#########..####.###################.########.##.......#.........##########..####..##.....###..###.##","###############.###################.###########......####.###...##########..####.###.........####.##","#################################...##########........##################..........##................","#################################...###########.......#################............#................"]}];
const AUTO_WALLS = true; // false로 바꾸면 준비된 맵의 벽을 깔지 않아요 (맵 에디터에서 직접 칠한 경우)
let preset = null;
const presetWall = {};

function presetTiles(chars) {
  const out = [];
  if (!preset) return out;
  for (let y = 0; y < preset.rows.length; y++) {
    for (let x = 0; x < preset.rows[y].length; x++) {
      if (chars.indexOf(preset.rows[y][x]) >= 0) out.push({ x: x, y: y });
    }
  }
  return out;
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
  if (presetWall[x + "," + y]) return true;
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
  preset = null;
  for (const m of PRESETS) {
    if (m.rows.length === Map.height && m.rows[0].length === Map.width) preset = m;
  }
  if (preset && !builtinFits && AUTO_WALLS) {
    // 준비된 맵의 벽 자동 설치 (지정영역을 직접 칠한 경우에도)
    for (const t of presetTiles("#")) {
      Map.putTileEffect(t.x, t.y, 1); // 1 = 통과 불가
      presetWall[key(t.x, t.y)] = true;
    }
  }

  if (hasCustom) {
    mapMode = "custom";
    spots.jail = locationTiles(LOC.jail);
    spots.pad = locationTiles(LOC.pad);
    spots.police = locationTiles(LOC.police);
    spots.thief = locationTiles(LOC.thief);
    spots.release = locationTiles(LOC.release);
    spots.lobby = locationTiles(LOC.lobby);
    // 지정영역이 빠진 선택 항목은 준비된 맵의 글자로 채워요
    if (!spots.thief.length) spots.thief = presetTiles("T");
    if (!spots.lobby.length) spots.lobby = presetTiles("L");
  } else if (preset && !builtinFits) {
    mapMode = "preset";
    spots.jail = presetTiles("J");
    spots.pad = presetTiles("R");
    spots.police = presetTiles("P");
    spots.thief = presetTiles("T");
    spots.lobby = presetTiles("L");
    spots.release = [];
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

  if (mapMode === "custom" || mapMode === "preset") {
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
  setupGates();
}

// ---------------------------------------------------------------- 통행금지 길목 찾기
// 길목 = 양옆(또는 위아래)이 막힌 폭 3칸 이하의 통로. 그 통로를 가로지르는 한 줄을 '문'으로 써요.
const gates = []; // [[{x,y}, ...], ...]

function blockedForGate(x, y) {
  if (x < 0 || y < 0 || x >= Map.width || y >= Map.height) return true;
  if (mapMode === "builtin") return SOLID.indexOf(MAP_ROWS[y][x]) >= 0;
  return isBlocked(x, y);
}

function setupGates() {
  gates.length = 0;
  const custom = locationTiles(LOC.curfew).length > 0;
  if (custom) {
    // 선생님이 '통행금지' 지정영역을 그렸으면 영역 하나가 문 하나
    for (const name of LOC.curfew) {
      if (!Map.hasLocation(name)) continue;
      for (const loc of Map.getLocationList(name)) {
        const gate = [];
        for (let y = loc.y; y < loc.y + Math.max(1, loc.height || 1); y++) {
          for (let x = loc.x; x < loc.x + Math.max(1, loc.width || 1); x++) gate.push({ x: x, y: y });
        }
        gates.push(gate);
      }
    }
    return;
  }
  // 준비된 맵에 C로 표시한 길목: 이어진 C 묶음 하나가 문 하나
  const cTiles = mapMode === "preset" || mapMode === "custom" ? presetTiles("C") : [];
  if (cTiles.length) {
    const left = {};
    for (const t of cTiles) left[key(t.x, t.y)] = t;
    for (const t of cTiles) {
      if (!left[key(t.x, t.y)]) continue;
      const gate = [];
      const stack = [t];
      delete left[key(t.x, t.y)];
      while (stack.length) {
        const c = stack.pop();
        gate.push(c);
        for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const k = key(c.x + d[0], c.y + d[1]);
          if (left[k]) {
            stack.push(left[k]);
            delete left[k];
          }
        }
      }
      gates.push(gate);
    }
    return;
  }
  const special = {};
  for (const list of [spots.jail, spots.pad, spots.police, spots.release, spots.lobby]) {
    for (const t of list) special[key(t.x, t.y)] = true;
  }
  // 기본 맵에서는 건물/연못/울타리/테두리 사이만 길목으로 봐요 (나무·덤불 사이 틈은 제외)
  const wall = function (x, y) {
    if (x < 0 || y < 0 || x >= Map.width || y >= Map.height) return true;
    if (mapMode === "builtin") return "#WXF".indexOf(MAP_ROWS[y][x]) >= 0;
    return isBlocked(x, y);
  };
  const free = function (x, y) {
    return !blockedForGate(x, y) && !special[key(x, y)];
  };
  const found = [];
  const seen = {};
  for (let y = 1; y < Map.height - 1; y++) {
    for (let x = 1; x < Map.width - 1; x++) {
      if (!free(x, y)) continue;
      // 가로 폭 (세로로 지나가는 통로)
      let l = x;
      let r = x;
      while (!wall(l - 1, y)) l--;
      while (!wall(r + 1, y)) r++;
      // 세로 폭 (가로로 지나가는 통로)
      let u = y;
      let d = y;
      while (!wall(x, u - 1)) u--;
      while (!wall(x, d + 1)) d++;
      let line = null;
      if (r - l + 1 <= 3 && d - u + 1 > 3) {
        line = [];
        for (let gx = l; gx <= r; gx++) line.push({ x: gx, y: y });
      } else if (d - u + 1 <= 3 && r - l + 1 > 3) {
        line = [];
        for (let gy = u; gy <= d; gy++) line.push({ x: x, y: gy });
      }
      if (!line) continue;
      if (line.some(function (t) {
        return special[key(t.x, t.y)];
      })) continue;
      // 나무가 있는 칸은 그대로 두고 빈칸에만 바리케이드
      const gate = line.filter(function (t) {
        return free(t.x, t.y);
      });
      const id = key(line[0].x, line[0].y) + "/" + line.length + (line[0].y === line[line.length - 1].y ? "h" : "v");
      if (gate.length && !seen[id]) {
        seen[id] = true;
        found.push(gate);
      }
    }
  }
  // 같은 통로에 문이 줄줄이 생기지 않게 4칸 이상 떨어진 것만
  shuffle(found);
  const centers = [];
  for (const gate of found) {
    const c = centerOf(gate);
    const near = centers.some(function (o) {
      return Math.abs(o.x - c.x) + Math.abs(o.y - c.y) < 5;
    });
    if (near) continue;
    centers.push(c);
    gates.push(gate);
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


const SPRITE_BARRIER = App.loadSpritesheet("barrier.png");

// ---------------------------------------------------------------- 아이템
// kind: active(내가 원할 때 사용) / passive(가지고만 있으면 계속 효과)
// 숫자를 바꾸면 바로 반영돼요 (cd = 쿨타임 초, dur = 지속 초)
const ITEMS = {
  // 도둑
  stealth: { role: "thief", kind: "active", name: "은신", icon: "👻", cd: 30, dur: 3, desc: "3초 동안 투명해져요. 일반 경찰은 못 보고 못 잡아요. 대신 속도 절반" },
  sprint: { role: "thief", kind: "active", name: "전력질주", icon: "💨", cd: 20, dur: 4, desc: "4초 동안 이동 속도 2배!" },
  key: { role: "thief", kind: "active", name: "열쇠", icon: "🔑", uses: 1, range: 3, desc: "감옥 가까이(3칸)에서 쓰면 갇힌 친구들을 모두 풀어 줘요 (1번)" },
  jailbreak: { role: "thief", kind: "active", name: "탈옥", icon: "⛓️", uses: 1, wait: 5, desc: "감옥에 갇히고 5초 뒤에 혼자 탈옥할 수 있어요 (1번)" },
  disguise: { role: "thief", kind: "active", name: "분장", icon: "🎭", cd: 30, dur: 5, desc: "5초 동안 겉모습만 경찰로 변해요. 잡힐 수는 있어요" },
  // 경찰
  dog: { role: "police", kind: "passive", name: "탐지견", icon: "🐕", sense: 8, desc: "시야가 넓어지고, 근처에 은신한 도둑을 찾아내 잡을 수 있어요" },
  taser: { role: "police", kind: "active", name: "테이저건", icon: "⚡", cd: 30, charges: 2, range: 5, stun: 3, desc: "Z키로 발사! 5칸 안의 도둑을 3초 동안 멈춰요 (2발)" },
  wanted: { role: "police", kind: "passive", name: "지명수배", icon: "📜", show: 3, total: 7, desc: "도둑 3명의 위치를 지도에 계속 표시해요. 잡히면 다른 도둑으로 (총 7명)" },
  heli: { role: "police", kind: "active", name: "헬기지원", icon: "🚁", cd: 30, dur: 10, desc: "10초 동안 어둠이 걷히고 맵 전체가 보여요" },
  curfew: { role: "police", kind: "active", name: "통행금지", icon: "🚧", cd: 30, dur: 7, gates: 8, desc: "맵 곳곳 길목을 7초 동안 막아요. 경찰은 지나갈 수 있어요" },
};
const ITEM_ORDER = {
  thief: ["stealth", "sprint", "key", "jailbreak", "disguise"],
  police: ["dog", "taser", "wanted", "heli", "curfew"],
};
const HELI_ZOOM = 0.45; // 헬기지원 중 화면 배율 (작을수록 넓게)
const DOG_ZOOM_RATE = 0.8; // 탐지견: 화면 배율 x0.8 (조금 더 넓게)
const DOG_VISION_RATE = 1.5; // 탐지견: 밝은 원 x1.5

function itemsFor(role) {
  return (ITEM_ORDER[role] || []).filter(function (id) {
    return id !== "curfew" || gates.length > 0; // 길목이 없는 맵에서는 통행금지를 빼요
  });
}

// ---------------------------------------------------------------- 게임 상태
let phase = "lobby"; // lobby | items | countdown | playing | ended
let phaseTimer = 0; // 현재 단계가 시작된 뒤 지난 초
let roundMinutes = DEFAULT_MINUTES;
let policeSetting = 0; // 0이면 자동 (약 1/4)
let gameTime = 0; // 앱이 켜진 뒤 지난 초
let hudTimer = 0;
let checkTimer = 0;
let lastRescueAt = -10;
let zoom = DEFAULT_ZOOM;
let vision = DEFAULT_VISION;
const barriers = {}; // "x,y" -> 사라지는 시각
let barrierCount = 0;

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
    resetItemState(t);
  }
  return t;
}

/** 라운드마다 아이템 관련 상태를 처음으로 */
function resetItemState(t) {
  t.item = null;
  t.readyAt = 0; // 쿨타임이 끝나는 시각
  t.uses = 0; // 남은 횟수 (열쇠, 탈옥, 테이저건)
  t.jailedAt = 0;
  t.stunUntil = 0;
  t.stealthUntil = 0;
  t.sprintUntil = 0;
  t.disguiseUntil = 0;
  t.heliUntil = 0;
  t.curfewUntil = 0;
  t.wantedTargets = []; // 지명수배 중인 도둑 id
  t.wantedUsed = 0;
  t.lastFx = "";
  t.lastSkill = "";
}

function allPlayers() {
  const list = [];
  for (const p of App.players) list.push(p);
  return list;
}

function findPlayer(id) {
  for (const p of App.players) if (p.id === id) return p;
  return null;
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

const inGame = function () {
  return phase === "items" || phase === "countdown" || phase === "playing";
};
const isStealthed = function (t) {
  return gameTime < t.stealthUntil;
};
const isStunned = function (t) {
  return gameTime < t.stunUntil;
};
const isDisguised = function (t) {
  return gameTime < t.disguiseUntil;
};
const hasDog = function (t) {
  return t.role === "police" && t.item === "dog";
};

// ---------------------------------------------------------------- 캐릭터 모습
function applyLook(p) {
  const t = tagOf(p);
  if (t.role === "police") {
    p.sprite = SPRITE_POLICE;
    p.title = t.item === "dog" ? "🐕 경찰" : "👮 경찰";
    p.titleColor = 0x4d8dff;
  } else if (t.role === "thief") {
    p.sprite = SPRITE_THIEF;
    p.titleColor = 0xff9a3c;
    if (t.jailed) {
      p.title = "🔒 감옥";
      p.titleColor = 0x9aa0ad;
    } else if (isStunned(t)) {
      p.title = "⚡ 기절";
      p.titleColor = 0xffe14d;
    } else if (isDisguised(t)) {
      // 분장: 겉모습만 경찰
      p.sprite = SPRITE_POLICE;
      p.title = "👮 경찰";
      p.titleColor = 0x4d8dff;
    } else {
      p.title = gameTime < t.protectedUntil ? "⭐ 무적" : "🏃 도둑";
    }
  } else {
    p.sprite = null; // 대기 중에는 ZEP 기본 아바타
    p.title = t.spectator ? "관전" : null;
  }
  // 게임 중 관전자(늦게 온 학생, 관전 모드 선생님)와 은신한 도둑은 다른 사람에게 안 보여요
  p.hidden = (inGame() && t.role === "none") || (t.role === "thief" && !t.jailed && isStealthed(t));
  applyVision(p);
  applyAttack(p);
  p.sendUpdated();
}

/** 시야: 게임 중 경찰/도둑은 화면을 확대하고 주변을 어둡게 (스포트라이트) */
function applyVision(p) {
  const t = tagOf(p);
  if (inGame() && t.role !== "none") {
    if (gameTime < t.heliUntil) {
      // 헬기지원: 어둠 없이 맵 전체
      p.displayRatio = HELI_ZOOM;
      p.cameraEffect = 0;
    } else {
      const dog = hasDog(t);
      const v = dog ? Math.round(vision * DOG_VISION_RATE) : vision;
      p.displayRatio = dog ? Math.round(zoom * DOG_ZOOM_RATE * 100) / 100 : zoom;
      p.cameraEffect = v > 0 ? 1 : 0; // 1 = SPOTLIGHT
      p.cameraEffectParam1 = v;
    }
    p.enableFreeView = false; // '둘러보기'로 맵을 훔쳐보지 못하게
  } else {
    p.displayRatio = inGame() ? SPECTATOR_ZOOM : 1;
    p.cameraEffect = 0;
    p.enableFreeView = null; // 맵 설정을 따름
  }
}

/** Z키 공격: 테이저건을 가진 경찰만, 쏠 수 있을 때만 */
function applyAttack(p) {
  const t = tagOf(p);
  const canShoot = phase === "playing" && t.role === "police" && t.item === "taser" && t.uses > 0 && gameTime >= t.readyAt;
  p.disableAttack = !canShoot;
  if (t.item === "taser" && t.role === "police") {
    p.attackType = 2; // 원거리 (날아가는 그림)
    p.attackParam1 = ITEMS.taser.range;
    p.attackParam2 = 1;
  } else {
    p.attackType = 0;
  }
}

function setSpeed(p) {
  const t = tagOf(p);
  let speed = THIEF_SPEED;
  if (t.role === "police") {
    speed = phase === "items" || phase === "countdown" ? 0 : POLICE_SPEED;
  } else if (t.role === "thief") {
    if (phase === "items") speed = 0;
    else if (t.jailed) speed = JAILED_SPEED;
    else if (isStunned(t)) speed = 0;
    else {
      speed = THIEF_SPEED;
      if (isStealthed(t)) speed *= 0.5;
      if (gameTime < t.sprintUntil) speed *= 2;
    }
  }
  p.moveSpeed = Math.round(speed);
  p.sendUpdated();
}

/** 효과가 시작/끝날 때만 모습·속도를 다시 계산 */
function refreshEffects(p) {
  const t = tagOf(p);
  const fx = [
    t.jailed,
    isStunned(t),
    isStealthed(t),
    gameTime < t.sprintUntil,
    isDisguised(t),
    gameTime < t.heliUntil,
    gameTime < t.protectedUntil,
    phase === "playing" && t.item === "taser" && t.uses > 0 && gameTime >= t.readyAt,
  ].join();
  if (fx === t.lastFx) return;
  t.lastFx = fx;
  applyLook(p);
  setSpeed(p);
  updateSkill(p);
}

// ---------------------------------------------------------------- 위젯 (상단 정보창, 아이템 카드, 스킬 아이콘, 지도)
function ensureHud(p) {
  const t = tagOf(p);
  if (!t.hud) t.hud = p.showWidget("hud.html", "top", 420, 70);
}

function updateHud(p) {
  const t = tagOf(p);
  if (!t.hud) return;
  const c = counts();
  let timeText = "대기실";
  if (phase === "items") timeText = "아이템 " + Math.max(0, Math.ceil(ITEM_PICK_SECONDS - phaseTimer));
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

function closeWidget(t, name) {
  if (t[name]) {
    t[name].destroy();
    t[name] = null;
  }
}

function closeItemWidgets(p) {
  const t = tagOf(p);
  closeWidget(t, "cards");
  closeWidget(t, "skill");
  closeWidget(t, "radar");
}

/** 아이템 고르기 카드 */
function openCards(p) {
  const t = tagOf(p);
  closeWidget(t, "cards");
  const list = itemsFor(t.role).map(function (id) {
    const it = ITEMS[id];
    return { id: id, name: it.name, icon: it.icon, desc: it.desc, kind: it.kind };
  });
  t.cards = p.isMobile ? p.showWidget("items.html", "middle", 360, 560) : p.showWidget("items.html", "middle", 820, 330);
  t.cards.onMessage.Add(function (sender, data) {
    onWidgetMessage(sender || p, data);
  });
  t.cards.sendMessage({ type: "cards", role: t.role, items: list, left: Math.max(0, ITEM_PICK_SECONDS - phaseTimer), mobile: !!p.isMobile });
}

/** 오른쪽 아래 스킬 아이콘 */
function openSkill(p) {
  const t = tagOf(p);
  closeWidget(t, "skill");
  if (!t.item) return;
  t.skill = p.showWidget("skill.html", "bottomright", 170, 190);
  t.skill.onMessage.Add(function (sender, data) {
    onWidgetMessage(sender || p, data);
  });
  t.lastSkill = "";
  updateSkill(p);
}

/** 지명수배/탐지견 경찰의 작은 지도 */
function openRadar(p) {
  const t = tagOf(p);
  closeWidget(t, "radar");
  if (t.role !== "police" || (t.item !== "wanted" && t.item !== "dog")) return;
  const w = 200;
  const h = Math.max(80, Math.min(200, Math.round((w * Map.height) / Math.max(1, Map.width))));
  t.radar = p.showWidget("radar.html", "topright", w + 16, h + 40);
  t.radar.sendMessage({ type: "setup", w: Map.width, h: Map.height, rows: miniMapRows(), title: ITEMS[t.item].icon + " " + ITEMS[t.item].name });
}

/** 작은 지도용 맵 모양: 0 길, 1 벽, 2 감옥 (한 번만 만들어 둬요) */
let miniRows = null;
function miniMapRows() {
  if (miniRows) return miniRows;
  miniRows = [];
  for (let y = 0; y < Map.height; y++) {
    let row = "";
    for (let x = 0; x < Map.width; x++) row += jailKeys[key(x, y)] ? "2" : blockedForGate(x, y) ? "1" : "0";
    miniRows.push(row);
  }
  return miniRows;
}

function onWidgetMessage(p, data) {
  if (!data || !p) return;
  if (data.type === "pick") pickItem(p, data.id);
  if (data.type === "use") useItem(p);
}

/** 스킬 아이콘 상태: ready / cooldown / active / used / locked / passive */
function skillState(p) {
  const t = tagOf(p);
  const it = ITEMS[t.item];
  const s = { state: "ready", left: 0, total: 0, charges: -1, hint: "" };
  if (!it) return s;
  if (it.kind === "passive") {
    s.state = "passive";
    s.hint = t.item === "wanted" ? "추적 " + t.wantedUsed + "/" + it.total : "항상 켜짐";
    return s;
  }
  if (t.item === "key" || t.item === "jailbreak") s.charges = t.uses;
  if (t.item === "taser") s.charges = t.uses;
  const policeWaiting = t.role === "police" && phase !== "playing";
  if (t.item === "jailbreak") {
    if (t.uses <= 0) s.state = "used";
    else if (!t.jailed) {
      s.state = "locked";
      s.hint = "감옥에 갇히면";
    } else if (gameTime - t.jailedAt < it.wait) {
      s.state = "cooldown";
      s.left = it.wait - (gameTime - t.jailedAt);
      s.total = it.wait;
    }
    return s;
  }
  if (t.item === "key") {
    if (t.uses <= 0) s.state = "used";
    else if (t.jailed) {
      s.state = "locked";
      s.hint = "감옥 안";
    }
    return s;
  }
  if (it.dur) {
    const activeUntil = { stealth: t.stealthUntil, sprint: t.sprintUntil, disguise: t.disguiseUntil, heli: t.heliUntil, curfew: t.curfewUntil || 0 }[t.item];
    if (gameTime < activeUntil) {
      s.state = "active";
      s.left = activeUntil - gameTime;
      s.total = it.dur;
      return s;
    }
  }
  if (t.item === "taser" && t.uses <= 0) s.state = "used";
  else if (policeWaiting) {
    s.state = "locked";
    s.hint = "출발 후";
  } else if (t.role === "thief" && (t.jailed || phase === "items")) {
    s.state = "locked";
    s.hint = t.jailed ? "감옥 안" : "";
  } else if (gameTime < t.readyAt) {
    s.state = "cooldown";
    s.left = t.readyAt - gameTime;
    s.total = it.cd;
  }
  return s;
}

function updateSkill(p) {
  const t = tagOf(p);
  if (!t.skill || !t.item) return;
  const it = ITEMS[t.item];
  const s = skillState(p);
  // 상태가 바뀔 때만 보내요. 남은 시간은 위젯이 알아서 줄여요.
  const k = s.state + "|" + s.charges + "|" + s.hint;
  if (k === t.lastSkill) return;
  t.lastSkill = k;
  t.skill.sendMessage({
    type: "skill",
    name: it.name,
    icon: it.icon,
    state: s.state,
    left: s.left,
    total: s.total,
    charges: s.charges,
    hint: s.hint,
    key: t.item === "taser" ? "Z / Q" : "Q",
    mobile: !!p.isMobile,
  });
}

function updateRadar(p) {
  const t = tagOf(p);
  if (!t.radar) return;
  const marks = [];
  if (t.item === "wanted") {
    for (const id of t.wantedTargets) {
      const q = findPlayer(id);
      if (q) marks.push({ x: q.tileX, y: q.tileY, c: "#ff4d4d", n: q.name });
    }
  }
  if (t.item === "dog") {
    for (const q of App.players) {
      const qt = tagOf(q);
      if (qt.role !== "thief" || qt.jailed || !isStealthed(qt)) continue;
      if (Math.abs(q.tileX - p.tileX) + Math.abs(q.tileY - p.tileY) <= ITEMS.dog.sense) marks.push({ x: q.tileX, y: q.tileY, c: "#c77dff", n: "👻" });
    }
  }
  t.radar.sendMessage({
    type: "marks",
    me: { x: p.tileX, y: p.tileY },
    marks: marks,
    note: t.item === "wanted" ? "추적 " + t.wantedUsed + "/" + ITEMS.wanted.total : marks.length ? "근처에 숨은 도둑!" : "냄새를 맡는 중…",
  });
}

function formatTime(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m + ":" + (r < 10 ? "0" : "") + r;
}

// ---------------------------------------------------------------- 아이템 고르기 / 사용
function pickItem(p, id) {
  const t = tagOf(p);
  if (phase !== "items" || t.role === "none" || t.item) return;
  if (itemsFor(t.role).indexOf(id) < 0) return;
  giveItem(p, id);
  if (t.cards) t.cards.sendMessage({ type: "picked", id: id });
  p.showCenterLabel(ITEMS[id].icon + " " + ITEMS[id].name + " 선택!", 0xffffff, 0x333a55, 0, 1200);
}

function giveItem(p, id) {
  const t = tagOf(p);
  const it = ITEMS[id];
  t.item = id;
  t.readyAt = 0;
  t.uses = it.uses || it.charges || 0;
  t.wantedTargets = [];
  t.wantedUsed = 0;
}

function finishItemPick() {
  for (const p of App.players) {
    const t = tagOf(p);
    if (t.role === "none") continue;
    if (!t.item) {
      const id = pick(itemsFor(t.role));
      giveItem(p, id);
      p.showCenterLabel("⏰ 시간이 끝나서 " + ITEMS[id].icon + " " + ITEMS[id].name + "이(가) 골라졌어요", 0xffffff, 0x333a55, 0, 2000);
    }
    closeWidget(t, "cards");
    openSkill(p);
    openRadar(p);
    applyLook(p);
  }
}

/** Q키, Z키(테이저건), 스킬 아이콘 클릭 */
function useItem(p) {
  const t = tagOf(p);
  const it = ITEMS[t.item];
  if (!it || it.kind !== "active") return;
  const s = skillState(p);
  if (s.state !== "ready") {
    if (s.state === "cooldown") p.showCenterLabel(it.icon + " " + Math.ceil(s.left) + "초 뒤에 쓸 수 있어요", 0xffffff, 0x333a55, 0, 800);
    else if (s.state === "used") p.showCenterLabel(it.icon + " 이미 다 썼어요", 0xffffff, 0x333a55, 0, 800);
    else if (s.state === "locked" && s.hint) p.showCenterLabel(it.icon + " " + s.hint + " 쓸 수 있어요", 0xffffff, 0x333a55, 0, 800);
    return;
  }
  if (phase !== "playing" && phase !== "countdown") return;
  const id = t.item;

  if (id === "stealth") {
    t.stealthUntil = gameTime + it.dur;
    t.readyAt = gameTime + it.cd;
    p.showCenterLabel("👻 은신! 3초 동안 투명해요", 0xffffff, 0x5b3a8a, 0, 1200);
  } else if (id === "sprint") {
    t.sprintUntil = gameTime + it.dur;
    t.readyAt = gameTime + it.cd;
    p.showCenterLabel("💨 전력질주!", 0xffffff, 0xc4600f, 0, 1000);
  } else if (id === "disguise") {
    t.disguiseUntil = gameTime + it.dur;
    t.readyAt = gameTime + it.cd;
    p.showCenterLabel("🎭 경찰로 분장! (잡힐 수는 있어요)", 0xffffff, 0x1f4fbf, 0, 1200);
  } else if (id === "key") {
    if (!nearJail(p, it.range)) {
      p.showCenterLabel("🔑 감옥 가까이(3칸 안)에서 써야 해요", 0xffffff, 0x333a55, 0, 1200);
      return;
    }
    if (counts().jailed === 0) {
      p.showCenterLabel("🔑 감옥에 갇힌 친구가 없어요", 0xffffff, 0x333a55, 0, 1200);
      return;
    }
    t.uses--;
    App.sayToAll("🔑 " + p.name + "이(가) 열쇠로 감옥 문을 열었어요!", 0x7dff9a);
    rescueAll(p);
  } else if (id === "jailbreak") {
    t.uses--;
    breakOut(p);
  } else if (id === "taser") {
    t.uses--;
    t.readyAt = gameTime + it.cd;
    fireTaser(p);
  } else if (id === "heli") {
    t.heliUntil = gameTime + it.dur;
    t.readyAt = gameTime + it.cd;
    p.showCenterLabel("🚁 헬기 지원! 10초 동안 맵 전체가 보여요", 0xffffff, 0x1f4fbf, 0, 1500);
  } else if (id === "curfew") {
    t.curfewUntil = gameTime + it.dur;
    t.readyAt = gameTime + it.cd;
    placeCurfew(it.gates, it.dur);
    App.sayToAll("🚧 " + p.name + " 경찰이 통행금지를 선포했어요! (" + it.dur + "초)", 0xffb84d);
  }
  refreshEffects(p);
  updateSkill(p);
}

function nearJail(p, range) {
  for (const j of spots.jail) {
    if (Math.max(Math.abs(j.x - p.tileX), Math.abs(j.y - p.tileY)) <= range) return true;
  }
  return false;
}

function breakOut(p) {
  const t = tagOf(p);
  t.jailed = false;
  t.protectedUntil = gameTime + PROTECT_SECONDS;
  const spot = pick(spots.thief.length ? spots.thief : spots.release);
  p.spawnAt(spot.x, spot.y);
  p.showCenterLabel("⛓️ 탈옥 성공! 3초 동안은 잡히지 않아요", 0xffffff, 0x2f9d55, 0, 2000);
  App.sayToAll("⛓️ " + p.name + "이(가) 탈옥했어요!", 0x7dff9a);
}

// 방향: 1 왼쪽, 2 위, 3 오른쪽, 4 아래, 5 왼위, 6 왼아래, 7 오른위, 8 오른아래
const DIRS = { 1: [-1, 0], 2: [0, -1], 3: [1, 0], 4: [0, 1], 5: [-1, -1], 6: [-1, 1], 7: [1, -1], 8: [1, 1] };

function fireTaser(cop) {
  const it = ITEMS.taser;
  const d = DIRS[cop.dir] || [0, 1];
  const len = Math.sqrt(d[0] * d[0] + d[1] * d[1]);
  let best = null;
  let bestAlong = 99;
  for (const q of App.players) {
    const qt = tagOf(q);
    if (qt.role !== "thief" || qt.jailed || isStealthed(qt) || gameTime < qt.protectedUntil) continue;
    const dx = q.tileX - cop.tileX;
    const dy = q.tileY - cop.tileY;
    const along = (dx * d[0] + dy * d[1]) / len;
    const side = Math.abs(dx * d[1] - dy * d[0]) / len;
    if (along < 0 || along > it.range || side > 1) continue;
    if (!clearLine(cop.tileX, cop.tileY, q.tileX, q.tileY)) continue;
    if (along < bestAlong) {
      bestAlong = along;
      best = q;
    }
  }
  if (!best) {
    cop.showCenterLabel("⚡ 빗나갔어요! (남은 " + tagOf(cop).uses + "발)", 0xffffff, 0x333a55, 0, 1000);
    return;
  }
  stun(best, it.stun);
  cop.showCenterLabel("⚡ " + best.name + " 명중! (남은 " + tagOf(cop).uses + "발)", 0xffffff, 0x1f4fbf, 0, 1200);
}

function stun(thief, sec) {
  const t = tagOf(thief);
  t.stunUntil = gameTime + sec;
  t.stealthUntil = 0;
  thief.showCenterLabel("⚡ 테이저건에 맞았어요! " + sec + "초 동안 못 움직여요", 0x000000, 0xffe14d, 0, sec * 1000);
  refreshEffects(thief);
}

/** 두 칸 사이에 벽이 없는지 */
function clearLine(x0, y0, x1, y1) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 1; i < n; i++) {
    const x = Math.round(x0 + ((x1 - x0) * i) / n);
    const y = Math.round(y0 + ((y1 - y0) * i) / n);
    if (blockedForGate(x, y) && !jailKeys[key(x, y)]) return false;
  }
  return true;
}

// ---------------------------------------------------------------- 통행금지 바리케이드
function placeCurfew(count, dur) {
  const list = shuffle(gates.slice()).slice(0, count);
  for (const gate of list) {
    for (const tile of gate) {
      const k = key(tile.x, tile.y);
      if (!barriers[k]) {
        Map.putObject(tile.x, tile.y, SPRITE_BARRIER, { overlap: true });
        barrierCount++;
      }
      barriers[k] = Math.max(barriers[k] || 0, gameTime + dur);
    }
  }
  // 바리케이드가 생긴 자리에 서 있던 도둑은 밖으로
  for (const p of App.players) {
    const t = tagOf(p);
    if (t.role === "thief" && !t.jailed && barriers[key(p.tileX, p.tileY)]) pushOut(p);
  }
}

function clearBarriers(all) {
  for (const k in barriers) {
    if (!all && gameTime < barriers[k]) continue;
    const xy = k.split(",");
    Map.putObject(Number(xy[0]), Number(xy[1]), null);
    delete barriers[k];
    barrierCount--;
  }
  if (all) barrierCount = 0;
}

function pushOut(p) {
  const t = tagOf(p);
  if (t.safeX !== undefined && !barriers[key(t.safeX, t.safeY)]) {
    p.spawnAt(t.safeX, t.safeY);
    return;
  }
  // 가장 가까운, 막히지 않은 칸
  for (let r = 1; r <= 4; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const x = p.tileX + dx;
        const y = p.tileY + dy;
        if (!barriers[key(x, y)] && !blockedForGate(x, y) && !jailKeys[key(x, y)]) {
          p.spawnAt(x, y);
          return;
        }
      }
    }
  }
}

/** 매 프레임: 도둑은 바리케이드를 지나갈 수 없어요 (경찰은 통과) */
function enforceBarriers() {
  for (const p of App.players) {
    const t = tagOf(p);
    if (t.role !== "thief" || t.jailed) continue;
    const k = key(p.tileX, p.tileY);
    if (barriers[k]) {
      pushOut(p);
      if (!t.barrierWarned || gameTime - t.barrierWarned > 2) {
        t.barrierWarned = gameTime;
        p.showCenterLabel("🚧 통행금지! 다른 길로 가세요", 0xffffff, 0xb83232, 0, 1000);
      }
    } else {
      t.safeX = p.tileX;
      t.safeY = p.tileY;
    }
  }
}

// ---------------------------------------------------------------- 지명수배
function updateWanted(cop) {
  const t = tagOf(cop);
  const it = ITEMS.wanted;
  // 잡혔거나 나간 도둑은 목록에서 빼요
  t.wantedTargets = t.wantedTargets.filter(function (id) {
    const q = findPlayer(id);
    return q && tagOf(q).role === "thief" && !tagOf(q).jailed;
  });
  while (t.wantedTargets.length < it.show && t.wantedUsed < it.total) {
    const pool = App.players.filter(function (q) {
      const qt = tagOf(q);
      return qt.role === "thief" && !qt.jailed && t.wantedTargets.indexOf(q.id) < 0;
    });
    if (!pool.length) break;
    const target = pick(pool);
    t.wantedTargets.push(target.id);
    t.wantedUsed++;
    if (phase === "playing") cop.sendMessage("📜 지명수배: " + target.name + " (" + t.wantedUsed + "/" + it.total + ")", 0xff7070);
  }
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

  clearBarriers(true);
  for (const p of App.players) {
    const t = tagOf(p);
    t.role = "none";
    t.jailed = false;
    t.protectedUntil = 0;
    t.catches = 0;
    t.rescues = 0;
    resetItemState(t);
    closeItemWidgets(p);
  }
  players.forEach(function (p, i) {
    const t = tagOf(p);
    t.role = i < policeCount ? "police" : "thief";
    const spot = t.role === "police" ? policeSpots[i % policeSpots.length] : thiefSpots[i % thiefSpots.length];
    p.spawnAt(spot.x, spot.y);
  });

  // 1단계: 아이템 고르기 (모두 멈춤)
  setPhase("items");
  for (const p of App.players) {
    const t = tagOf(p);
    applyLook(p);
    setSpeed(p);
    if (t.role === "none") continue;
    openCards(p);
    const who = t.role === "police" ? "👮 당신은 경찰!" : "🏃 당신은 도둑!";
    p.showCenterLabel(who + " " + ITEM_PICK_SECONDS + "초 안에 아이템을 골라요 (카드 클릭 또는 숫자 1~5)", 0xffffff, t.role === "police" ? 0x1f4fbf : 0xc4600f, 0, 4000);
  }
  App.sayToAll("🚔 경찰과 도둑! 경찰 " + policeCount + "명, 도둑 " + (players.length - policeCount) + "명, " + roundMinutes + "분. 먼저 아이템을 골라요!", 0xffd633);
}

/** 2단계: 도둑 먼저 출발 (경찰은 준비 시간 동안 멈춤) */
function startCountdown() {
  finishItemPick();
  setPhase("countdown");
  for (const p of App.players) {
    const t = tagOf(p);
    applyLook(p);
    setSpeed(p);
    if (t.role === "police") p.showCenterLabel("👮 " + COUNTDOWN_SECONDS + "초 뒤에 출발해요. 도둑에게 닿으면 잡혀요!", 0xffffff, 0x1f4fbf, 0, COUNTDOWN_SECONDS * 1000);
    if (t.role === "thief") p.showCenterLabel("🏃 경찰이 출발하기 전에 도망가세요! (아이템: Q키)", 0xffffff, 0xc4600f, 0, COUNTDOWN_SECONDS * 1000);
  }
}

function setPhase(next) {
  phase = next;
  phaseTimer = 0;
}

function endRound(winner, reason) {
  setPhase("ended");
  clearBarriers(true);
  let topCop = null;
  let topThief = null;
  for (const p of App.players) {
    const t = tagOf(p);
    if (t.role === "police" && t.catches > 0 && (!topCop || t.catches > tagOf(topCop).catches)) topCop = p;
    if (t.role === "thief" && t.rescues > 0 && (!topThief || t.rescues > tagOf(topThief).rescues)) topThief = p;
    t.stealthUntil = 0;
    t.disguiseUntil = 0;
    t.heliUntil = 0;
    closeItemWidgets(p);
    applyLook(p); // 결과 발표 때는 시야 제한, 은신, 분장을 풀어요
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
  clearBarriers(true);
  for (const p of App.players) {
    const t = tagOf(p);
    if (t.jailed || t.role !== "none") {
      const spot = pick(spots.lobby.length ? spots.lobby : spots.release);
      if (spot) p.spawnAt(spot.x, spot.y);
    }
    t.role = "none";
    t.jailed = false;
    t.protectedUntil = 0;
    resetItemState(t);
    closeItemWidgets(p);
    applyLook(p);
    setSpeed(p);
  }
}

function jail(cop, thief) {
  const t = tagOf(thief);
  t.jailed = true;
  t.jailedAt = gameTime;
  t.stunUntil = 0;
  t.stealthUntil = 0;
  t.sprintUntil = 0;
  t.disguiseUntil = 0;
  tagOf(cop).catches++;
  const spot = pick(spots.jail);
  thief.spawnAt(spot.x, spot.y);
  refreshEffects(thief);
  const hint = t.item === "jailbreak" && t.uses > 0 ? " (5초 뒤 Q키로 탈옥!)" : "";
  thief.showCenterLabel("😵 잡혔어요! 친구가 노란 구출 발판을 밟아 줄 때까지 기다려요" + hint, 0xffffff, 0xb83232, 0, 3000);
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
    refreshEffects(p);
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
  if (!inGame()) return;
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
  const tt = tagOf(thief);
  if (gameTime < tt.protectedUntil) return;
  // 은신한 도둑은 탐지견 경찰만 잡을 수 있어요
  if (isStealthed(tt) && !hasDog(tagOf(cop))) return;
  jail(cop, thief);
}

// ---------------------------------------------------------------- 이벤트
App.onInit.Add(function () {
  setupMap();
});

App.onStart.Add(function () {
  const problem = mapProblems();
  if (problem) App.sayToAll("⚠️ 경찰과 도둑: " + problem, 0xff7070);
  else App.sayToAll("✅ 경찰과 도둑 준비 완료 (" + (mapMode === "builtin" ? "기본 맵" : mapMode === "preset" ? "준비된 맵 " + preset.name : preset ? "직접 만든 맵 + " + preset.name + " 벽" : "직접 만든 맵") + ", 통행금지 길목 " + gates.length + "곳)", 0x7dff9a);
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
  closeWidget(t, "hud");
  closeItemWidgets(p);
  // 나간 사람은 App.players에서 빠진 뒤 다시 계산
  App.runLater(checkWin, 0.1);
});

// 터치하면 잡혀요: 플레이어끼리 부딪힐 때
App.onPlayerTouched.Add(function (sender, target, x, y) {
  tryCatch(sender, target);
});

// 아이템 사용: Q키 / 테이저건은 Z키도 / 아이템 고르기: 숫자 1~5
App.addOnKeyDown(81, function (p) {
  useItem(p);
});
App.addOnKeyDown(90, function (p) {
  if (tagOf(p).item === "taser") useItem(p);
});
for (let n = 0; n < 5; n++) {
  (function (index) {
    App.addOnKeyDown(49 + index, function (p) {
      if (phase !== "items") return;
      const id = itemsFor(tagOf(p).role)[index];
      if (id) pickItem(p, id);
    });
  })(n);
}

// 선생님 명령어 (채팅창에 입력, '!'로 시작하면 채팅창에 보이지 않아요)
App.onSay.Add(function (p, text) {
  if (!text || text.charAt(0) !== "!") return;
  const parts = text.trim().split(/\s+/);
  const cmd = parts[0];
  const num = parseInt(parts[1], 10);

  if (cmd === "!도움") {
    p.sendMessage("🛠 !시작 [분] 게임 시작 / !종료 지금 끝내기 / !시간 N 라운드 시간(분) / !경찰 N 경찰 수(0=자동) / !시야 N 밝은 원 크기(0=끔) / !줌 N 화면 확대(1=보통) / !관전 나는 빠지기", 0xffd633);
    p.sendMessage("🎒 아이템: 시작하면 20초 동안 카드에서 골라요 (클릭 또는 숫자 1~5). 사용은 Q키, 테이저건은 Z키, 또는 오른쪽 아래 아이콘 클릭", 0xffd633);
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
    if (inGame()) return p.sendMessage("이미 게임 중이에요. 먼저 !종료 하세요.");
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

  if (phase === "items") {
    let waiting = 0;
    for (const p of App.players) {
      const t = tagOf(p);
      if (t.role !== "none" && !t.item) waiting++;
    }
    // 시간이 끝나거나, 모두 골랐으면 1초 뒤 바로 출발
    if (phaseTimer >= ITEM_PICK_SECONDS || (waiting === 0 && phaseTimer >= 1)) startCountdown();
  }

  if (phase === "countdown" && phaseTimer >= COUNTDOWN_SECONDS) {
    setPhase("playing");
    for (const p of App.players) {
      tagOf(p).lastFx = "";
      refreshEffects(p); // 경찰 출발 + 테이저건 준비
    }
    App.showCenterLabel("🚨 경찰 출발!", 0xffffff, 0x1f4fbf, 0, 1500);
  }

  if (barrierCount > 0 && (phase === "playing" || phase === "countdown")) enforceBarriers();

  if (phase === "countdown" || phase === "playing") {
    if (phase === "playing" && phaseTimer >= roundMinutes * 60) {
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
      if (phase === "playing" || phase === "countdown") {
        const t = tagOf(p);
        if (t.item === "wanted") updateWanted(p);
        updateRadar(p);
      }
    }
  }
});

/** 0.1초마다: 아이템 효과 시작/끝, 같은 칸 잡기(터치 보완), 탐지견, 구출 발판, 감옥 탈출 방지 */
function tick() {
  if (barrierCount > 0) clearBarriers(false);
  const players = allPlayers();
  const cops = [];
  const thieves = [];
  for (const p of players) {
    const t = tagOf(p);
    refreshEffects(p);
    updateSkill(p);
    if (t.role === "police") cops.push(p);
    if (t.role === "thief") thieves.push(p);
  }
  if (phase !== "playing") return;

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
      t.lastFx = "";
      refreshEffects(th);
    }
    for (const cop of cops) {
      const dx = Math.abs(cop.tileX - th.tileX);
      const dy = Math.abs(cop.tileY - th.tileY);
      // 같은 칸에 겹친 경우도 잡힌 것으로 처리
      // 은신한 도둑은 안 보여서 부딪힐 수 없으니, 탐지견 경찰은 바로 옆 칸이면 잡아요
      const reach = isStealthed(t) && hasDog(tagOf(cop)) ? 1 : 0;
      if (dx <= reach && dy <= reach) {
        tryCatch(cop, th);
        if (t.jailed) break;
      }
    }
    if (t.jailed) continue;
    // 구출 발판
    if (padKeys[key(th.tileX, th.tileY)] && gameTime - lastRescueAt > 1) {
      if (counts().jailed > 0) rescueAll(th);
    }
  }
}
