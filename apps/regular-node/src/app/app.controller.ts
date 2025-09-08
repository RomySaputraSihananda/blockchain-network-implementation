import { Controller, Get, Post, Body, Param, Inject } from '@nestjs/common';
import { Transaction } from '@blockchain-network/shared-types';
import { AppService } from './app.service';

@Controller()
export class AppController {
  @Inject(AppService)
  private appService: AppService;

  @Get('blockchain')
  getBlockchain() {
    return {
      chain: this.appService.getBlockchain(),
      length: this.appService.getBlockchain().length,
      isValid: this.appService.validateChain(),
    };
  }

  @Get('transactions/pending')
  getPendingTransactions() {
    return {
      transactions: this.appService.getPendingTransactions(),
      count: this.appService.getPendingTransactions().length,
    };
  }

  @Post('transactions')
  async createTransaction(@Body() transaction: Transaction) {
    await this.appService.createTransaction(transaction);
    return {
      message: 'Transaction created and broadcasted',
      transaction,
      timestamp: Date.now(),
    };
  }

  @Get('balance/:address')
  getBalance(@Param('address') address: string) {
    return {
      address,
      balance: this.appService.getBalance(address),
      timestamp: Date.now(),
    };
  }

  @Get('node/info')
  getNodeInfo() {
    return {
      nodeInfo: this.appService.getNodeInfo(),
      connected: this.appService.isConnected(),
      timestamp: Date.now(),
    };
  }

  @Post('sync')
  async requestSync() {
    const result = await this.appService.requestSync();
    return {
      message: 'Sync requested',
      result,
      timestamp: Date.now(),
    };
  }

  @Get('validate')
  validateChain() {
    return {
      isValid: this.appService.validateChain(),
      chainLength: this.appService.getBlockchain().length,
      timestamp: Date.now(),
    };
  }
}
