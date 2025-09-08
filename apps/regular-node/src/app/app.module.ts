import { Module } from '@nestjs/common';
import { BlockchainService } from '@blockchain-network/shared-blockchain';
import { SocketClientService } from '@blockchain-network/shared-p2p';
import { AppService } from './app.service';
import { AppController } from './app.controller';

@Module({
  controllers: [AppController],
  providers: [AppService, BlockchainService, SocketClientService],
})
export class AppModule {}
