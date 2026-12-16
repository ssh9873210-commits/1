// 부하 테스트용 봇: 여러 명이 동시에 접속해 게임 한 판을 진행해요.
// 사용법: npm run bots -- [봇 수=33] [방 코드=bot-test] [라운드 초=60]
// 사람이 직접 같은 방 코드로 들어가서 봇들과 함께 플레이해 볼 수도 있어요.
import { Client, type Room } from "@colyseus/sdk";
import { SEND_RATE_MS, findTiles, moveWithCollision, speedOf, type Role } from "../shared/game";

const COUNT = Number(process.argv[2] ?? 33);
const CODE = process.argv[3] ?? "bot-test";
const SECONDS = Number(process.argv[4] ?? 60);
const URL = process.env.SERVER ?? "http://localhost:2567";

const PADS = findTiles("R");
const events = { catch: 0, rescue: 0 };
let ended = false;

type Bot = { room: Room<any, any>; x: number; y: number; tp: number; dir: number; goal: { x: number; y: number } | null };

async function main() {
  const client = new Client(URL);
  const bots: Bot[] = [];
  for (let i = 0; i < COUNT; i++) {
    const room = await client.joinOrCreate("cops", { name: `봇${i + 1}`, code: CODE });
    bots.push({ room, x: 0, y: 0, tp: -1, dir: Math.random() * Math.PI * 2, goal: null });
  }
  console.log(`봇 ${bots.length}명 접속 완료 (방 ${bots[0].room.roomId})`);

  const host = bots[0].room;
  host.onMessage("event", (ev: { type: "catch" | "rescue" }) => events[ev.type]++);
  for (const b of bots.slice(1)) b.room.onMessage("event", () => {});
  host.onMessage("notice", (m: { text: string }) => console.log("알림:", m.text));

  await sleep(1000);
  host.send("settings", { seconds: SECONDS });
  await sleep(300);
  host.send("start");

  const started = Date.now();
  let lastLog = 0;
  const timer = setInterval(() => {
    const state = host.state;
    for (const b of bots) stepBot(b);
    if (Date.now() - lastLog > 5000) {
      lastLog = Date.now();
      let jailed = 0;
      let thieves = 0;
      state.players.forEach((p: any) => {
        if (p.role === "thief") {
          thieves++;
          if (p.jailed) jailed++;
        }
      });
      console.log(`[${((Date.now() - started) / 1000).toFixed(0)}s] 단계=${state.phase} 남은시간=${state.timeLeft} 감옥=${jailed}/${thieves} 체포=${events.catch} 구출=${events.rescue}`);
    }
    if (state.phase === "ended" && !ended) {
      ended = true;
      console.log(`결과: ${state.winner} 승리 (${state.endReason}) / 체포 ${events.catch}번, 구출 ${events.rescue}번`);
      clearInterval(timer);
      Promise.all(bots.map((b) => b.room.leave())).then(() => process.exit(0));
    }
  }, SEND_RATE_MS);
}

function stepBot(b: Bot) {
  const state = b.room.state;
  const me = state.players?.get(b.room.sessionId);
  if (!me) return;
  if (me.tp !== b.tp) {
    b.x = me.x;
    b.y = me.y;
    b.tp = me.tp;
    b.goal = null;
  }
  if (me.jailed) return;
  if (state.phase === "countdown" && me.role === "police") return;
  if (state.phase !== "countdown" && state.phase !== "playing") return;

  const role = me.role as Role;
  let target: { x: number; y: number } | null = null;
  if (role === "police") {
    // 가장 가까운 자유로운 도둑을 쫓아가요
    let best = Infinity;
    state.players.forEach((p: any) => {
      if (p.role !== "thief" || p.jailed) return;
      const d = Math.hypot(p.x - b.x, p.y - b.y);
      if (d < best) {
        best = d;
        target = p;
      }
    });
  } else if (role === "thief") {
    // 가끔 구출 발판으로 가요
    if (!b.goal && Math.random() < 0.004) b.goal = PADS[Math.floor(Math.random() * PADS.length)];
    target = b.goal;
  }

  let dir = b.dir;
  if (target) dir = Math.atan2((target as any).y - b.y, (target as any).x - b.x) + (Math.random() - 0.5) * 0.6;
  else if (Math.random() < 0.05) b.dir += (Math.random() - 0.5) * 2;

  const dist = speedOf(role) * (SEND_RATE_MS / 1000);
  const next = moveWithCollision(b.x, b.y, Math.cos(dir) * dist, Math.sin(dir) * dist);
  if (Math.abs(next.x - b.x) + Math.abs(next.y - b.y) < dist * 0.3) b.dir = Math.random() * Math.PI * 2;
  b.x = next.x;
  b.y = next.y;
  b.room.send("move", { x: Math.round(b.x), y: Math.round(b.y) });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
