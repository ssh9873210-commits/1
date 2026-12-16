// 경찰과 도둑 게임 방 (한 반 = 한 방)
import { Room, type Client } from "colyseus";
import { GameState, Player } from "./schema";
import {
  CATCH_DISTANCE,
  COUNTDOWN_SECONDS,
  MAX_NAME_LENGTH,
  MAX_PLAYERS,
  PROTECT_SECONDS,
  TILE,
  collides,
  findTiles,
  isOnTile,
  pathBlocked,
  speedOf,
  type Role,
} from "../shared/game";

type Spot = { x: number; y: number };

const JAIL_SPOTS = findTiles("J");
const POLICE_SPOTS = findTiles("P");
const PLAZA_SPOTS = findTiles(":"); // 감옥 둘레 광장
const JAIL_CENTER = {
  x: JAIL_SPOTS.reduce((s, p) => s + p.x, 0) / JAIL_SPOTS.length,
  y: JAIL_SPOTS.reduce((s, p) => s + p.y, 0) / JAIL_SPOTS.length,
};
const THIEF_SPOTS = findTiles(".,f").filter(
  (p) => Math.hypot(p.x - JAIL_CENTER.x, p.y - JAIL_CENTER.y) > 12 * TILE,
);

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** 칸 안에서 살짝 흩어진 위치 (여러 명이 한 점에 겹치지 않게) */
function jitter(spot: Spot): Spot {
  for (let i = 0; i < 10; i++) {
    const x = spot.x + (Math.random() - 0.5) * 12;
    const y = spot.y + (Math.random() - 0.5) * 12;
    if (!collides(x, y)) return { x, y };
  }
  return spot;
}

function cleanName(raw: unknown, fallback: string): string {
  const name = String(raw ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, MAX_NAME_LENGTH);
  return name || fallback;
}

export class CopsRoom extends Room<{ state: GameState }> {
  maxClients = MAX_PLAYERS;
  patchRate = 50; // 초당 20번 상태 전송
  maxMessagesPerSecond = 60;

  private lastMoveAt = new Map<string, number>();
  private protectedUntil = new Map<string, number>();
  private lastEmoteAt = new Map<string, number>();
  private phaseEndsAt = 0;
  private joinCount = 0;

  onCreate(options: { code?: string }) {
    this.state = new GameState();
    this.setMetadata({ code: options.code ?? "" });

    this.onMessage("move", (client, msg: { x: number; y: number }) => this.handleMove(client, msg));

    this.onMessage("settings", (client, msg: { police?: number; seconds?: number }) => {
      if (client.sessionId !== this.state.hostId || this.state.phase !== "lobby") return;
      if (typeof msg?.police === "number") {
        this.state.policeSetting = Math.max(0, Math.min(20, Math.floor(msg.police)));
      }
      if (typeof msg?.seconds === "number") {
        this.state.roundSeconds = Math.max(60, Math.min(600, Math.floor(msg.seconds)));
      }
    });

    this.onMessage("start", (client) => {
      if (client.sessionId !== this.state.hostId) return;
      if (this.state.phase !== "lobby" && this.state.phase !== "ended") return;
      const error = this.startRound();
      if (error) client.send("notice", { text: error });
    });

    // 감정표현(경례/손 흔들기): 2초에 한 번까지만
    this.onMessage("emote", (client) => {
      const now = Date.now();
      if (now - (this.lastEmoteAt.get(client.sessionId) ?? 0) < 2000) return;
      const player = this.state.players.get(client.sessionId);
      if (!player || player.jailed) return;
      this.lastEmoteAt.set(client.sessionId, now);
      this.broadcast("emote", { id: client.sessionId });
    });

    this.onMessage("toLobby", (client) => {
      if (client.sessionId !== this.state.hostId) return;
      this.backToLobby();
    });

    this.setSimulationInterval(() => this.tick(), 50);
  }

  onJoin(client: Client, options: { name?: string }) {
    this.joinCount++;
    const player = new Player();
    player.name = cleanName(options?.name, `학생${this.joinCount}`);
    const spot = jitter(pick(PLAZA_SPOTS));
    player.x = Math.round(spot.x);
    player.y = Math.round(spot.y);
    // 게임 도중에 들어오면 다음 판까지 관전 (role = none)
    this.state.players.set(client.sessionId, player);
    if (!this.state.hostId) this.state.hostId = client.sessionId;
    this.lastMoveAt.set(client.sessionId, Date.now());
  }

  onDrop(client: Client) {
    // 와이파이가 잠깐 끊겨도 30초 안에 돌아오면 그대로 이어서 해요
    const player = this.state.players.get(client.sessionId);
    if (player) player.connected = false;
    this.allowReconnection(client, 30);
  }

  onReconnect(client: Client) {
    const player = this.state.players.get(client.sessionId);
    if (player) {
      player.connected = true;
      player.tp++; // 내 위치를 서버 기준으로 다시 맞추기
    }
    this.lastMoveAt.set(client.sessionId, Date.now());
  }

  onLeave(client: Client) {
    this.state.players.delete(client.sessionId);
    this.lastMoveAt.delete(client.sessionId);
    this.protectedUntil.delete(client.sessionId);
    this.lastEmoteAt.delete(client.sessionId);
    if (this.state.hostId === client.sessionId) {
      // 방장이 나가면 남은 사람 중 한 명이 방장이 돼요
      this.state.hostId = this.state.players.keys().next().value ?? "";
    }
    if (this.state.phase === "countdown" || this.state.phase === "playing") this.checkWin();
  }

  // ---------------------------------------------------------------- 이동 검증

  private handleMove(client: Client, msg: { x: number; y: number }) {
    const player = this.state.players.get(client.sessionId);
    if (!player || typeof msg?.x !== "number" || typeof msg?.y !== "number") return;
    if (!Number.isFinite(msg.x) || !Number.isFinite(msg.y)) return;
    if (this.state.phase === "countdown" && player.role === "police") return;

    const now = Date.now();
    const dt = Math.min(1, Math.max(0.05, (now - (this.lastMoveAt.get(client.sessionId) ?? now)) / 1000));
    this.lastMoveAt.set(client.sessionId, now);

    // 너무 멀리 움직였거나(속도 핵) 벽을 통과하면 거절하고 원래 위치로 되돌려요
    const dist = Math.hypot(msg.x - player.x, msg.y - player.y);
    const maxDist = speedOf(player.role as Role) * dt * 1.5 + 12;
    if (dist > maxDist || collides(msg.x, msg.y) || pathBlocked(player.x, player.y, msg.x, msg.y)) {
      player.tp++;
      return;
    }
    player.x = Math.round(msg.x);
    player.y = Math.round(msg.y);
  }

  // ---------------------------------------------------------------- 라운드 진행

  private startRound(): string | null {
    const ids = [...this.state.players.keys()];
    if (ids.length < 2) return "2명 이상 있어야 시작할 수 있어요.";

    const auto = Math.max(1, Math.round(ids.length / 4));
    const policeCount = Math.min(ids.length - 1, this.state.policeSetting || auto);

    shuffle(ids);
    const policeSpots = shuffle([...POLICE_SPOTS]);
    const thiefSpots = shuffle([...THIEF_SPOTS]);

    ids.forEach((id, i) => {
      const p = this.state.players.get(id)!;
      const isPolice = i < policeCount;
      p.role = isPolice ? "police" : "thief";
      p.jailed = false;
      p.protected = false;
      p.catches = 0;
      p.rescues = 0;
      const spot = jitter(isPolice ? policeSpots[i % policeSpots.length] : thiefSpots[i % thiefSpots.length]);
      p.x = Math.round(spot.x);
      p.y = Math.round(spot.y);
      p.tp++;
    });

    this.protectedUntil.clear();
    this.state.winner = "";
    this.state.endReason = "";
    this.state.round++;
    this.setPhase("countdown", COUNTDOWN_SECONDS);
    return null;
  }

  private setPhase(phase: "lobby" | "countdown" | "playing" | "ended", seconds = 0) {
    this.state.phase = phase;
    this.phaseEndsAt = Date.now() + seconds * 1000;
    this.state.timeLeft = seconds;
  }

  private backToLobby() {
    this.state.players.forEach((p) => {
      if (p.jailed) {
        const spot = jitter(pick(PLAZA_SPOTS));
        p.x = Math.round(spot.x);
        p.y = Math.round(spot.y);
        p.tp++;
      }
      p.role = "none";
      p.jailed = false;
      p.protected = false;
    });
    this.state.winner = "";
    this.setPhase("lobby");
  }

  private endRound(winner: "police" | "thief", reason: string) {
    this.state.winner = winner;
    this.state.endReason = reason;
    this.setPhase("ended");
  }

  private tick() {
    const phase = this.state.phase;
    if (phase !== "countdown" && phase !== "playing") return;
    const now = Date.now();
    this.state.timeLeft = Math.max(0, Math.ceil((this.phaseEndsAt - now) / 1000));

    if (phase === "countdown") {
      if (now >= this.phaseEndsAt) this.setPhase("playing", this.state.roundSeconds);
      return;
    }

    // 무적 시간 끝내기
    for (const [id, until] of this.protectedUntil) {
      if (now >= until) {
        this.protectedUntil.delete(id);
        const p = this.state.players.get(id);
        if (p) p.protected = false;
      }
    }

    const police: Player[] = [];
    const freeThieves: Player[] = [];
    let jailedCount = 0;
    this.state.players.forEach((p) => {
      if (p.role === "police") police.push(p);
      else if (p.role === "thief") {
        if (p.jailed) jailedCount++;
        else freeThieves.push(p);
      }
    });

    // 잡기: 경찰이 자유로운 도둑에게 닿으면 감옥으로
    for (const cop of police) {
      for (const thief of freeThieves) {
        if (thief.jailed || thief.protected) continue;
        if (Math.hypot(cop.x - thief.x, cop.y - thief.y) <= CATCH_DISTANCE) {
          const caughtAt = { x: thief.x, y: thief.y };
          const spot = jitter(pick(JAIL_SPOTS));
          thief.jailed = true;
          thief.x = Math.round(spot.x);
          thief.y = Math.round(spot.y);
          thief.tp++;
          cop.catches++;
          jailedCount++;
          this.broadcast("event", { type: "catch", by: cop.name, who: thief.name, ...caughtAt });
        }
      }
    }

    // 구출: 자유로운 도둑이 구출 발판을 밟으면 갇힌 도둑이 모두 풀려나요
    if (jailedCount > 0) {
      const rescuer = freeThieves.find((t) => !t.jailed && isOnTile(t.x, t.y, "R"));
      if (rescuer) {
        let freed = 0;
        this.state.players.forEach((p, id) => {
          if (p.role !== "thief" || !p.jailed) return;
          const spot = jitter(pick(PLAZA_SPOTS));
          p.jailed = false;
          p.protected = true;
          p.x = Math.round(spot.x);
          p.y = Math.round(spot.y);
          p.tp++;
          this.protectedUntil.set(id, now + PROTECT_SECONDS * 1000);
          freed++;
        });
        rescuer.rescues++;
        this.broadcast("event", { type: "rescue", by: rescuer.name, count: freed, x: rescuer.x, y: rescuer.y });
      }
    }

    this.checkWin();
  }

  private checkWin() {
    let police = 0;
    let thieves = 0;
    let free = 0;
    this.state.players.forEach((p) => {
      if (p.role === "police") police++;
      if (p.role === "thief") {
        thieves++;
        if (!p.jailed) free++;
      }
    });

    if (police === 0) return this.endRound("thief", "경찰이 모두 나갔어요");
    if (thieves === 0) return this.endRound("police", "도둑이 모두 나갔어요");
    if (this.state.phase !== "playing") return;
    if (free === 0) return this.endRound("police", "도둑을 모두 잡았어요!");
    if (Date.now() >= this.phaseEndsAt) this.endRound("thief", "시간이 끝날 때까지 살아남았어요!");
  }
}
