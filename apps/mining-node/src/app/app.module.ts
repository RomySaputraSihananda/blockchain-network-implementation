import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { BlockchainService } from '@blockchain-network/shared-blockchain';
import { SocketClientService } from '@blockchain-network/shared-p2p';

@Module({
  controllers: [AppController],
  providers: [AppService, BlockchainService, SocketClientService],
})
export class AppModule {}
