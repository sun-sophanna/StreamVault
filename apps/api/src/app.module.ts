import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { TypeOrmModule } from "@nestjs/typeorm";
import Joi from "joi";
import { AuthModule } from "./auth/auth.module";
import { databaseOptions } from "./database/database-options";
import { HealthModule } from "./health/health.module";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [".env", "apps/api/.env"],
      validationSchema: Joi.object({
        PORT: Joi.number().port().default(3000),
        CORS_ORIGIN: Joi.string().uri().default("http://localhost:5173"),
        DATABASE_URL: Joi.string()
          .uri({ scheme: ["postgres", "postgresql"] })
          .required(),
        REDIS_URL: Joi.string()
          .uri({ scheme: ["redis", "rediss"] })
          .required(),
        JWT_ACCESS_SECRET: Joi.string().min(32).required(),
        JWT_REFRESH_SECRET: Joi.string().min(32).required(),
        JWT_ACCESS_TTL: Joi.number().integer().positive().required(),
        JWT_REFRESH_TTL: Joi.number().integer().positive().required(),
      }),
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        databaseOptions(config.getOrThrow<string>("DATABASE_URL")),
    }),
    HealthModule,
    AuthModule,
  ],
})
export class AppModule {}
