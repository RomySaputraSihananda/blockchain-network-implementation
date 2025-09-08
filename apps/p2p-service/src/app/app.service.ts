import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { BlockchainService } from '@blockchain-network/shared-blockchain';
import { SocketGateway } from '@blockchain-network/shared-p2p';
import { NodeInfo, NetworkStats } from '@blockchain-network/shared-types';

@Injectable()
export class AppService implements OnModuleInit {
  @Inject(BlockchainService)
  private readonly blockchainService: BlockchainService;
  @Inject(SocketGateway)
  private readonly socketGateway: SocketGateway;

  onModuleInit() {
    Logger.log('P2P Service initialized');
    this.startNetworkMonitoring();
  }

  private startNetworkMonitoring(): void {
    setInterval(() => {
      this.performNetworkHealthCheck();
    }, 30000);

    setInterval(() => {
      this.cleanupInactiveNodes();
    }, 300000);
  }

  private performNetworkHealthCheck(): void {
    const connectedNodes = this.socketGateway.getConnectedNodes();
    const miningNodes = this.socketGateway.getMiningNodes();
    const regularNodes = this.socketGateway.getRegularNodes();

    Logger.log(
      `Network Health Check - Total: ${connectedNodes.length}, Mining: ${miningNodes.length}, Regular: ${regularNodes.length}`
    );

    this.socketGateway.broadcastToAll({
      type: 'SYNC_REQUEST',
      data: {
        networkStats: this.getNetworkStats(),
        timestamp: Date.now(),
      },
    });
  }

  private cleanupInactiveNodes(): void {
    const nodes = this.socketGateway.getConnectedNodes();
    const now = Date.now();
    const timeout = 5 * 60 * 1000;

    nodes.forEach((node) => {
      if (node.lastSeen && now - node.lastSeen > timeout) {
        Logger.log(`Marking node as inactive: ${node.id}`);
        node.isActive = false;
      }
    });
  }

  getNetworkStats(): NetworkStats {
    const connectedNodes = this.socketGateway.getConnectedNodes();
    const blockchainStats = this.blockchainService.getNetworkStats();

    return {
      totalNodes: connectedNodes.length,
      miningNodes: this.socketGateway.getMiningNodes().length,
      regularNodes: this.socketGateway.getRegularNodes().length,
      chainLength: blockchainStats.chainLength,
      pendingTransactions: blockchainStats.pendingTransactions,
      averageBlockTime: blockchainStats.averageBlockTime,
      networkHashRate: blockchainStats.networkHashRate,
    };
  }

  getConnectedNodes(): NodeInfo[] {
    return this.socketGateway.getConnectedNodes();
  }

  getBlockchain() {
    return this.blockchainService.chain;
  }

  broadcastTransaction(transaction: any): void {
    this.socketGateway.broadcastToAll({
      type: 'NEW_TRANSACTION',
      data: transaction,
    });
  }

  broadcastBlock(block: any): void {
    this.socketGateway.broadcastToAll({
      type: 'NEW_BLOCK',
      data: block,
    });
  }

  requestMining(data: any): void {
    this.socketGateway.broadcastToMiningNodes({
      type: 'MINING_REQUEST',
      data,
    });
  }
}
