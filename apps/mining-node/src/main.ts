/**
 * This is not a production server yet!
 * This is only a minimal backend to get started.
 */

import { NestFactory } from '@nestjs/core';
import { AppModule } from './app/app.module';
import { Logger } from '@nestjs/common';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.enableCors({
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  app.setGlobalPrefix('api/v1');

  const port = process.env.HTTP_PORT || 3002;
  await app.listen(port);

  Logger.log(`Mining Node running on port ${port}`);
  Logger.log(`Socket port: ${process.env.SOCKET_PORT || 7001}`);
  Logger.log(
    `Auto-mining: ${process.env.AUTO_MINE === 'true' ? 'Enabled' : 'Disabled'}`
  );
  Logger.log(
    `P2P Service URL: ${process.env.P2P_SERVICE_URL || 'http://localhost:3003'}`
  );
}

bootstrap();
