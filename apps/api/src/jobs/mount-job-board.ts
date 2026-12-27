import { INestApplication } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { UserRole } from "@streamvault/shared";
import { createBullBoard } from "@bull-board/api";
import { BullMQAdapter } from "@bull-board/api/bullMQAdapter";
import { ExpressAdapter } from "@bull-board/express";
import { DataSource } from "typeorm";
import { isAccountBlocked } from "../auth/account-status";
import { AuthSession } from "../users/auth-session.entity";
import { User } from "../users/user.entity";
import { JobTrackerService } from "./job-tracker.service";

interface BoardRequest { headers: { cookie?: string }; originalUrl: string; secure?: boolean }
interface BoardResponse { status(code: number): BoardResponse; end(body?: string): void; redirect(url: string): void; setHeader(name: string, value: string): void }
type BoardNext = () => void;

export function mountJobBoard(app: INestApplication): () => void {
  const config = app.get(ConfigService);
  const jwt = app.get(JwtService);
  const db = app.get(DataSource);
  const tracker = app.get(JobTrackerService);
  const adapter = new ExpressAdapter();
  adapter.setBasePath("/admin/queues");
  const board = createBullBoard({ queues: [], serverAdapter: adapter });
  const authenticate = async (request: BoardRequest, response: BoardResponse, next: BoardNext) => {
    try {
      const url = new URL(request.originalUrl, "http://localhost");
      const ticket = url.searchParams.get("ticket");
      const cookie = request.headers.cookie?.split("; ").find((part) => part.startsWith("sv_job_board="))?.slice("sv_job_board=".length);
      const token = ticket ?? cookie;
      if (!token) { response.status(401).end("Unauthorized"); return; }
      const claims = await jwt.verifyAsync<{ sub: string; ver: number; sid?: string; purpose: string }>(token,
        { secret: config.getOrThrow<string>("JWT_ACCESS_SECRET") });
      if (claims.purpose !== (ticket ? "bull-board" : "bull-board-session")) { response.status(401).end("Unauthorized"); return; }
      const user = await db.getRepository(User).findOneBy({ id: claims.sub });
      if (!user || user.role !== UserRole.Admin || isAccountBlocked(user) || user.authTokenVersion !== claims.ver || user.mustChangePassword) {
        response.status(403).end("Forbidden"); return;
      }
      if (claims.sid) {
        const session = await db.getRepository(AuthSession).findOneBy({ id: claims.sid, userId: user.id });
        if (!session || session.revokedAt) { response.status(401).end("Unauthorized"); return; }
      }
      if (ticket) {
        const sessionToken = await jwt.signAsync({ sub: user.id, ver: user.authTokenVersion, sid: claims.sid, purpose: "bull-board-session" },
          { secret: config.getOrThrow<string>("JWT_ACCESS_SECRET"), expiresIn: "30m" });
        response.setHeader("Set-Cookie", `sv_job_board=${sessionToken}; HttpOnly; SameSite=Lax; Path=/admin/queues; Max-Age=1800${request.secure ? "; Secure" : ""}`);
        response.redirect("/admin/queues");
        return;
      }
      next();
    } catch {
      response.status(401).end("Unauthorized");
    }
  };
  const express = app.getHttpAdapter().getInstance() as { use(path: string, guard: typeof authenticate, router: unknown): void };
  express.use("/admin/queues", authenticate, adapter.getRouter());
  return () => board.setQueues(tracker.allQueues().map((queue) => new BullMQAdapter(queue, { readOnlyMode: true })));
}
