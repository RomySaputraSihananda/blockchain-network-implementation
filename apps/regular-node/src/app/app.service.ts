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
} from '@blockchain-network/shared-types';
import { Subscription } from 'rxjs';

@Injectable()
export class AppService implements OnModuleInit, OnModuleDestroy {
  private messageSubscription: Subscription;
  private nodeInfo: NodeInfo;

  @Inject(BlockchainService)
  private blockchainService: BlockchainService;
  @Inject(SocketClientService)
  private socketClient: SocketClientService;

  async onModuleInit() {
    this.nodeInfo = {
      id: this.generateNodeId('regular'),
      type: 'REGULAR',
      address: 'localhost',
      httpPort: parseInt(process.env.HTTP_PORT || '3001'),
      socketPort: parseInt(process.env.SOCKET_PORT || '6001'),
      isActive: true,
    };
    try {
      const p2pServiceUrl =
        process.env.P2P_SERVICE_URL || 'http://localhost:3003';
      await this.socketClient.connect(p2pServiceUrl, this.nodeInfo);

      Logger.log(`Regular node ${this.nodeInfo.id} connected to network`);

      this.messageSubscription = this.socketClient
        .getMessages()
        .subscribe((message: SocketMessage) => this.handleMessage(message));

      setTimeout(() => {
        this.socketClient.requestSync();
      }, 2000);
    } catch (error) {
      Logger.error('Failed to connect to P2P service:', error);
    }
  }

  onModuleDestroy() {
    if (this.messageSubscription) {
      this.messageSubscription.unsubscribe();
    }
    this.socketClient.disconnect();
  }

  private handleMessage(message: SocketMessage): void {
    Logger.log(
      `Regular node received message: ${message.type} from ${message.nodeId}`
    );

    switch (message.type) {
      case 'NEW_TRANSACTION':
        this.handleNewTransaction(message.data);
        break;
      case 'NEW_BLOCK':
        this.handleNewBlock(message.data);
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
      Logger.log(`New transaction added: ${transaction.id}`);
    }
  }

  private handleNewBlock(blockData: any): void {
    const success = this.blockchainService.addMinedBlock(blockData);
    if (success) {
      Logger.log(`New block added to chain: ${blockData.index}`);
    }
  }

  private handleBlockchainResponse(chainData: any[]): void {
    if (!chainData || chainData.length === 0) return;

    const receivedChain = Array.isArray(chainData) ? chainData : [chainData];
    const latestReceived = receivedChain[receivedChain.length - 1];
    const latestLocal = this.blockchainService.getLatestBlock();

    if (latestReceived.index > latestLocal.index) {
      Logger.log(
        `Received longer chain. Local: ${latestLocal.index}, Received: ${latestReceived.index}`
      );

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
      nodeType: 'REGULAR',
    };

    this.socketClient.sendMessage(message);
  }

  private sendFullChain(): void {
    const message: SocketMessage = {
      type: 'RESPONSE_BLOCKCHAIN',
      data: this.blockchainService.chain,
      nodeId: this.nodeInfo.id,
      nodeType: 'REGULAR',
    };

    this.socketClient.sendMessage(message);
  }

  async createTransaction(transaction: Transaction): Promise<void> {
    const added = this.blockchainService.addTransaction(transaction);
    if (added) {
      await this.socketClient.broadcastTransaction(transaction);
      Logger.log(`Transaction created and broadcasted: ${transaction.id}`);
    }
  }

  getBlockchain() {
    return this.blockchainService.chain;
  }

  getPendingTransactions() {
    return this.blockchainService.pendingTransactions;
  }

  getBalance(address: string) {
    return this.blockchainService.getBalance(address);
  }

  validateChain() {
    return this.blockchainService.isChainValid();
  }

  getNodeInfo() {
    return this.nodeInfo;
  }

  isConnected() {
    return this.socketClient.isConnected();
  }

  async requestSync() {
    return this.socketClient.requestSync();
  }

  private generateNodeId(type: string): string {
    return `${type}_${Date.now()}_${Math.random().toString(36).substring(2)}`;
  }
}
