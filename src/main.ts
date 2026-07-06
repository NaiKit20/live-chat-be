import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // เปิด CORS ให้ Next.js (port 3000) เรียก REST/health check ได้
  app.enableCors({ origin: '*' });

  // ใช้ port 3002 (3000 = Next.js, 3001 ถูกใช้โดยบริการอื่นบนเครื่องนี้)
  const port = process.env.PORT ?? 3002;
  await app.listen(port);
  console.log(`🚀 Chat server running on http://localhost:${port}`);
}
bootstrap();
