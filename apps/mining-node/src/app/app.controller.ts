import { Controller, Get, Post, Body, Inject } from '@nestjs/common';
import { AppService } from './app.service';

@Controller()
export class AppController {
  @Inject(AppService)
  private readonly appService!: AppService;

  @Get('mining/status')
  getMiningStatus() {
    return this.appService.getMiningStatus();
  }

  @Post('mining/start')
  startMining() {
    this.appService.startMining();
    return {
      message: 'Mining started',
      timestamp: Date.now(),
    };
  }

  @Post('mining/stop')
  stopMining() {
    this.appService.stopMining();
    return {
      message: 'Mining stopped',
      timestamp: Date.now(),
    };
  }

  @Get('blockchain')
  getBlockchain() {
    return {
      chain: this.appService.getBlockchain(),
      length: this.appService.getBlockchain().length,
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
}
