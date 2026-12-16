// 서버 진입점: 게임 서버(Colyseus) + 브라우저 화면(정적 파일)을 한 포트에서 함께 제공해요.
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { Server } from "colyseus";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { CopsRoom } from "./CopsRoom";

const PORT = Number(process.env.PORT ?? 2567);
const here = path.dirname(fileURLToPath(import.meta.url));
const clientDist = path.resolve(here, "../dist");

const app = express();
app.get("/health", (_req, res) => {
  res.json({ ok: true });
});
app.use(express.static(clientDist));

const httpServer = http.createServer(app);
const gameServer = new Server({
  transport: new WebSocketTransport({ server: httpServer }),
});

// 같은 방 코드를 입력한 학생끼리 같은 방에 들어가요 (반마다 다른 코드 사용)
gameServer.define("cops", CopsRoom).filterBy(["code"]);

await gameServer.listen(PORT);
console.log(`경찰과 도둑 서버 실행 중: http://localhost:${PORT}`);
