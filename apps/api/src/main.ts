import "reflect-metadata";
import { config as loadDotenv } from "dotenv";
import { resolve } from "node:path";

loadDotenv({ path: resolve(process.cwd(), "../../.env") });
loadDotenv({ path: resolve(process.cwd(), ".env") });

import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { loadEnv } from "@contextgate/config";
import { resolveDatabaseUrl } from "@contextgate/db";
import { AppModule } from "./app.module";
import { AllExceptionsFilter } from "./common/filters/all-exceptions.filter";

async function bootstrap() {
  process.env.DATABASE_URL = resolveDatabaseUrl(process.env.DATABASE_URL);
  const env = loadEnv({
    ...process.env,
    AUTH_SECRET:
      process.env.AUTH_SECRET ?? "contextgate-local-dev-secret-change-me",
    DATABASE_URL: process.env.DATABASE_URL,
  });
  const app = await NestFactory.create(AppModule, { rawBody: false });

  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(cookieParser());
  app.enableCors({
    origin: env.CORS_ORIGIN.split(",").map((s) => s.trim()),
    credentials: true,
  });
  app.setGlobalPrefix("api");
  app.useGlobalFilters(new AllExceptionsFilter());

  const swagger = new DocumentBuilder()
    .setTitle("ContextGate API")
    .setDescription("Production AI Knowledge & Approval Engine")
    .setVersion("1.0.0")
    .addBearerAuth()
    .build();
  SwaggerModule.setup(
    "api/docs",
    app,
    SwaggerModule.createDocument(app, swagger),
  );

  await app.listen(env.API_PORT);
  console.log(`ContextGate API listening on http://localhost:${env.API_PORT}`);
  console.log(`Swagger: http://localhost:${env.API_PORT}/api/docs`);
}

bootstrap().catch((err) => {
  console.error(err);
  process.exit(1);
});
