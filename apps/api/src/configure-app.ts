import { INestApplication, ValidationPipe } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { ApiExceptionFilter } from "./common/api-exception.filter";
import helmet from "helmet";

export function configureApp(app: INestApplication): void {
  const config = app.get(ConfigService);
  if (config.get<boolean>("TRUST_PROXY"))
    app.getHttpAdapter().getInstance().set("trust proxy", 1);
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
      referrerPolicy: { policy: "no-referrer" },
      contentSecurityPolicy: { directives: { frameAncestors: ["'self'", "https://web.telegram.org", "https://*.telegram.org"] } },
    }),
  );
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new ApiExceptionFilter());
  app.enableCors({ origin: config.getOrThrow<string>("CORS_ORIGIN") });
  const swaggerConfig = new DocumentBuilder()
    .setTitle("StreamVault API")
    .setVersion("1.0")
    .addBearerAuth()
    .build();
  SwaggerModule.setup(
    "docs",
    app,
    SwaggerModule.createDocument(app, swaggerConfig),
  );
}
