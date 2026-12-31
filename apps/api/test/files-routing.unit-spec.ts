import assert from "node:assert/strict";
import { test } from "node:test";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { JwtAuthGuard } from "../src/auth/jwt-auth.guard";
import { RolesGuard } from "../src/auth/roles.guard";
import { AuditInterceptor } from "../src/audit/audit.interceptor";
import { FilesController } from "../src/files/files.controller";
import { FilesService } from "../src/files/files.service";

test("the static files inbox route is matched before a file ID", async () => {
  const module = await Test.createTestingModule({
    controllers: [FilesController],
    providers: [{ provide: FilesService, useValue: { inbox: async (page: number) => ({ items: [], total: 0, page, pages: 0 }) } }],
  })
    .overrideGuard(JwtAuthGuard).useValue({ canActivate: () => true })
    .overrideGuard(RolesGuard).useValue({ canActivate: () => true })
    .overrideInterceptor(AuditInterceptor).useValue({ intercept: (_context: unknown, next: { handle: () => unknown }) => next.handle() })
    .compile();
  const app = module.createNestApplication();
  try {
    await app.init();
    const response = await request(app.getHttpServer()).get("/files/inbox?page=2");
    assert.equal(response.status, 200);
    assert.deepEqual(response.body, { items: [], total: 0, page: 2, pages: 0 });
  } finally {
    await app.close();
  }
});
