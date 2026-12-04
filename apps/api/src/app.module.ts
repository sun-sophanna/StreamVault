import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import Joi from "joi";
import { HealthModule } from "./health/health.module";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ["apps/api/.env", ".env"],
      validationSchema: Joi.object({
        PORT: Joi.number().port().default(3000),
        CORS_ORIGIN: Joi.string().uri().default("http://localhost:5173"),
        DATABASE_URL: Joi.string().uri().optional(),
        REDIS_URL: Joi.string().uri().optional(),
      }),
    }),
    HealthModule,
  ],
})
export class AppModule {}
