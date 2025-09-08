import {
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
  Inject,
  Logger,
} from '@nestjs/common';
import { BlockchainService } from '@blockchain-network/shared-blockchain';
import { SocketClientService } from '@blockchain-network/shared-p2p';
import {
  SocketMessage,
  Transaction,
  NodeInfo,
  MiningJob,
} from '@blockchain-network/shared-types';
import { Subscription } from 'rxjs';

@Injectable()
export class AppService implements OnModuleInit, OnModuleDestroy {
  private messageSubscription!: Subscription;
  private nodeInfo: NodeInfo;
  private isMining = false;
  private miningJobs: Map<string, MiningJob> = new Map();
  private minerAddress: string;
  private autoMining = false;

  @Inject(BlockchainService)
  private readonly blockchainService: BlockchainService;
  @Inject(SocketClientService)
  private readonly socketClient: SocketClientService;

  async onModuleInit() {
    this.nodeInfo = {
      id: this.generateNodeId('mining'),
      type: 'MINING',
      address: 'localhost',
      httpPort: parseInt(process.env.HTTP_PORT || '3002'),
      socketPort: parseInt(process.env.SOCKET_PORT || '7001'),
      isActive: true,
    };

    this.minerAddress = `miner_${this.nodeInfo.id}`;
    this.autoMining = process.env.AUTO_MINE === 'true';

    try {
      const p2pServiceUrl =
        process.env.P2P_SERVICE_URL || 'http://localhost:3003';
      await this.socketClient.connect(p2pServiceUrl, this.nodeInfo);

      Logger.log(`Mining node ${this.nodeInfo.id} connected to network`);
      Logger.log(`Auto-mining: ${this.autoMining ? 'Enabled' : 'Disabled'}`);

      this.messageSubscription = this.socketClient
        .getMessages()
        .subscribe((message: SocketMessage) => this.handleMessage(message));

      if (this.autoMining) {
        this.startAutoMining();
      }

      setTimeout(() => {
        this.socketClient.requestSync();
      }, 2000);
    } catch (error) {
      console.error('Failed to connect to P2P service:', error);
    }
  }

  onModuleDestroy() {
    this.stopMining();
    if (this.messageSubscription) {
      this.messageSubscription.unsubscribe();
    }
    this.socketClient.disconnect();
  }

  private handleMessage(message: SocketMessage): void {
    Logger.log(
      `Mining node received message: ${message.type} from ${message.nodeId}`
    );

    switch (message.type) {
      case 'NEW_TRANSACTION':
        this.handleNewTransaction(message.data);
        break;
      case 'NEW_BLOCK':
        this.handleNewBlock(message.data);
        break;
      case 'MINING_REQUEST':
        this.handleMiningRequest(message.data);
        break;
      case 'RESPONSE_BLOCKCHAIN':
        this.handleBlockchainResponse(message.data);
        break;
      case 'SYNC_REQUEST':
        this.handleSyncRequest(message);
        break;
      case 'QUERY_LATEST':
        this.sendLatestBlock();
        break;
      case 'QUERY_ALL':
        this.sendFullChain();
        break;
    }
  }

  private handleNewTransaction(transaction: Transaction): void {
    const added = this.blockchainService.addTransaction(transaction);
    if (added) {
      Logger.log(`New transaction added to mining pool: ${transaction.id}`);

      if (
        this.autoMining &&
        !this.isMining &&
        this.blockchainService.pendingTransactions.length > 0
      ) {
        setTimeout(() => this.mineNextBlock(), 1000);
      }
    }
  }

  private handleNewBlock(blockData: any): void {
    if (this.isMining) {
      Logger.log('New block received, stopping current mining');
      this.isMining = false;
    }

    const success = this.blockchainService.addMinedBlock(blockData);
    if (success) {
      Logger.log(`New block added to chain: ${blockData.index}`);

      if (
        this.autoMining &&
        this.blockchainService.pendingTransactions.length > 0
      ) {
        setTimeout(() => this.mineNextBlock(), 2000);
      }
    }
  }

  private handleMiningRequest(data: any): void {
    Logger.log('Mining request received');
    if (
      !this.isMining &&
      this.blockchainService.pendingTransactions.length > 0
    ) {
      this.mineNextBlock();
    }
  }

  private handleBlockchainResponse(chainData: any[]): void {
    if (!chainData || chainData.length === 0) return;

    const receivedChain = Array.isArray(chainData) ? chainData : [chainData];
    const latestReceived = receivedChain[receivedChain.length - 1];
    const latestLocal = this.blockchainService.getLatestBlock();

    if (latestReceived.index > latestLocal.index) {
      Logger.log(
        `Mining node: Received longer chain. Local: ${latestLocal.index}, Received: ${latestReceived.index}`
      );

      if (this.isMining) {
        this.isMining = false;
        Logger.log('Stopping mining due to chain update');
      }

      if (
        receivedChain.length === 1 &&
        latestLocal.hash === latestReceived.previousHash
      ) {
        this.blockchainService.addMinedBlock(latestReceived);
      } else if (receivedChain.length > 1) {
        this.blockchainService.replaceChain(receivedChain);
      }
    }
  }

  private handleSyncRequest(message: SocketMessage): void {
    this.sendFullChain();
  }

  private sendLatestBlock(): void {
    const message: SocketMessage = {
      type: 'RESPONSE_BLOCKCHAIN',
      data: [this.blockchainService.getLatestBlock()],
      nodeId: this.nodeInfo.id,
      nodeType: 'MINING',
    };

    this.socketClient.sendMessage(message);
  }

  private sendFullChain(): void {
    const message: SocketMessage = {
      type: 'RESPONSE_BLOCKCHAIN',
      data: this.blockchainService.chain,
      nodeId: this.nodeInfo.id,
      nodeType: 'MINING',
    };

    this.socketClient.sendMessage(message);
  }

  async mineNextBlock(): Promise<void> {
    if (
      this.isMining ||
      this.blockchainService.pendingTransactions.length === 0
    ) {
      return;
    }

    this.isMining = true;
    const blockIndex = this.blockchainService.chain.length;

    Logger.log(`Mining node: Starting to mine block ${blockIndex}`);
    Logger.log(
      `Transactions to mine: ${this.blockchainService.pendingTransactions.length}`
    );

    try {
      const block = this.blockchainService.createBlockForMining(
        this.minerAddress
      );
      const jobId = this.generateJobId();

      const job: MiningJob = {
        id: jobId,
        block,
        difficulty: this.blockchainService.difficulty,
        status: 'IN_PROGRESS',
        createdAt: Date.now(),
      };

      this.miningJobs.set(jobId, job);

      const startTime = Date.now();
      await block.mineBlock(this.blockchainService.difficulty);
      const miningTime = Date.now() - startTime;

      if (!this.isMining) {
        Logger.log('Mining was interrupted');
        job.status = 'FAILED';
        return;
      }

      job.status = 'COMPLETED';
      job.completedAt = Date.now();

      Logger.log(`Block mined successfully in ${miningTime}ms`);

      const success = this.blockchainService.addMinedBlock(block);

      if (success) {
        await this.socketClient.broadcastBlock(block);
        Logger.log(
          `Block ${block.index} mined and broadcasted by ${this.minerAddress}`
        );
      }
    } catch (error) {
      console.error('Mining failed:', error);
    } finally {
      this.isMining = false;
    }
  }

  private startAutoMining(): void {
    Logger.log('Auto-mining started');

    setInterval(() => {
      if (
        !this.isMining &&
        this.blockchainService.pendingTransactions.length > 0 &&
        this.socketClient.isConnected()
      ) {
        Logger.log('Auto-mining: Starting new mining round');
        this.mineNextBlock();
      }
    }, 10000);
  }

  startMining(): void {
    if (
      !this.isMining &&
      this.blockchainService.pendingTransactions.length > 0
    ) {
      this.mineNextBlock();
    }
  }

  stopMining(): void {
    Logger.log('Mining stopped');
    this.isMining = false;
  }

  getMiningStatus() {
    const completedJobs = Array.from(this.miningJobs.values()).filter(
      (job) => job.status === 'COMPLETED'
    );
    const totalHashRate = this.calculateHashRate(completedJobs);

    return {
      isMining: this.isMining,
      autoMining: this.autoMining,
      minerAddress: this.minerAddress,
      pendingTransactions: this.blockchainService.pendingTransactions.length,
      difficulty: this.blockchainService.difficulty,
      totalJobs: this.miningJobs.size,
      completedJobs: completedJobs.length,
      hashRate: totalHashRate,
      connected: this.socketClient.isConnected(),
      nodeInfo: this.nodeInfo,
    };
  }

  private calculateHashRate(completedJobs: MiningJob[]): number {
    if (completedJobs.length === 0) return 0;

    const recentJobs = completedJobs.slice(-5);
    let totalHashes = 0;
    let totalTime = 0;

    for (const job of recentJobs) {
      if (job.completedAt && job.createdAt) {
        const hashes = Math.pow(2, job.difficulty) * job.block.nonce;
        const time = (job.completedAt - job.createdAt) / 1000;
        totalHashes += hashes;
        totalTime += time;
      }
    }

    return totalTime > 0 ? totalHashes / totalTime : 0;
  }

  getBlockchain() {
    return this.blockchainService.chain;
  }

  getNodeInfo() {
    return this.nodeInfo;
  }

  isConnected() {
    return this.socketClient.isConnected();
  }

  private generateNodeId(type: string): string {
    return `${type}_${Date.now()}_${Math.random().toString(36).substring(2)}`;
  }

  private generateJobId(): string {
    return `job_${Date.now()}_${Math.random().toString(36).substring(2)}`;
  }
}
