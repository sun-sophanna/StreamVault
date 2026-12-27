import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { ConfigService } from "@nestjs/config";
import { AppModule } from "./app.module";
import { configureApp } from "./configure-app";
import { Logger as PinoLogger } from "nestjs-pino";
import { mountJobBoard } from "./jobs/mount-job-board";

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useLogger(app.get(PinoLogger));
  app.enableShutdownHooks();
  const config = app.get(ConfigService);
  configureApp(app);
  const refreshJobBoard = mountJobBoard(app);
  await app.init();
  refreshJobBoard();
  await app.listen(config.getOrThrow<number>("PORT"));
}

void bootstrap();
