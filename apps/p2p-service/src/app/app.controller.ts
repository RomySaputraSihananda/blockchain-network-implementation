import { Controller, Get, Post, Body, Inject } from '@nestjs/common';
import { AppService } from './app.service';
import { Transaction } from '@blockchain-network/shared-types';

@Controller()
export class AppController {
  @Inject(AppService)
  private readonly appService: AppService;

  @Get('network/status')
  getNetworkStatus() {
    return {
      networkStats: this.appService.getNetworkStats(),
      connectedNodes: this.appService.getConnectedNodes(),
      timestamp: Date.now(),
    };
  }

  @Get('network/nodes')
  getConnectedNodes() {
    return {
      nodes: this.appService.getConnectedNodes(),
      total: this.appService.getConnectedNodes().length,
    };
  }

  @Get('blockchain')
  getBlockchain() {
    return {
      chain: this.appService.getBlockchain(),
      length: this.appService.getBlockchain().length,
    };
  }

  @Post('transactions/broadcast')
  broadcastTransaction(@Body() transaction: Transaction) {
    this.appService.broadcastTransaction(transaction);
    return {
      message: 'Transaction broadcasted to network',
      transaction,
      timestamp: Date.now(),
    };
  }

  @Post('blocks/broadcast')
  broadcastBlock(@Body('block') block: any) {
    this.appService.broadcastBlock(block);
    return {
      message: 'Block broadcasted to network',
      block,
      timestamp: Date.now(),
    };
  }

  @Post('mining/request')
  requestMining(@Body() data: any) {
    this.appService.requestMining(data);
    return {
      message: 'Mining request sent to mining nodes',
      data,
      timestamp: Date.now(),
    };
  }
}
