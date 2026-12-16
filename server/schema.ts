// 모든 학생에게 자동으로 동기화되는 게임 상태
import { schema, t } from "@colyseus/schema";

export const Player = schema(
  {
    name: t.string().default(""),
    role: t.string().default("none"), // none(대기) | police | thief
    x: t.int16().default(0),
    y: t.int16().default(0),
    jailed: t.boolean().default(false),
    protected: t.boolean().default(false), // 막 구출되어 잠깐 잡히지 않는 상태
    connected: t.boolean().default(true),
    catches: t.uint8().default(0), // 경찰: 잡은 수
    rescues: t.uint8().default(0), // 도둑: 구출한 횟수
    tp: t.uint16().default(0), // 서버가 위치를 강제로 옮길 때마다 1씩 늘어나요
  },
  "Player",
);
export type Player = InstanceType<typeof Player>;

export const GameState = schema(
  {
    players: t.map(Player),
    phase: t.string().default("lobby"), // lobby | countdown | playing | ended
    timeLeft: t.uint16().default(0), // 남은 초
    roundSeconds: t.uint16().default(180),
    policeSetting: t.uint8().default(0), // 0이면 자동 (인원의 약 1/4)
    hostId: t.string().default(""),
    winner: t.string().default(""), // police | thief
    endReason: t.string().default(""),
    round: t.uint16().default(0),
  },
  "GameState",
);
export type GameState = InstanceType<typeof GameState>;
