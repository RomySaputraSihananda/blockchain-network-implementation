import { Module } from '@nestjs/common';
import { BlockchainService } from '@blockchain-network/shared-blockchain';
import { SocketGateway } from '@blockchain-network/shared-p2p';
import { AppController } from './app.controller';
import { AppService } from './app.service';

@Module({
  controllers: [AppController],
  providers: [AppService, BlockchainService, SocketGateway],
})
export class AppModule {}
