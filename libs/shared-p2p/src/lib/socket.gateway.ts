import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Injectable, Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { SocketMessage, NodeInfo } from '@blockchain-network/shared-types';

@Injectable()
@WebSocketGateway({
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
    credentials: true,
  },
  transports: ['websocket', 'polling'],
  namespace: '/',
})
export class SocketGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(SocketGateway.name);
  private connectedNodes: Map<string, NodeInfo> = new Map();
  private socketToNode: Map<string, string> = new Map();

  handleConnection(client: Socket) {
    this.logger.log(`Client connected: ${client.id}`);

    client.emit('connected', {
      message: 'Connected to blockchain network',
      socketId: client.id,
      timestamp: Date.now(),
    });
  }

  handleDisconnect(client: Socket) {
    const nodeId = this.socketToNode.get(client.id);
    if (nodeId) {
      this.logger.log(`Node disconnected: ${nodeId}`);
      this.connectedNodes.delete(nodeId);
      this.socketToNode.delete(client.id);

      this.server.emit('nodeDisconnected', { nodeId });
    }

    this.logger.log(`Client disconnected: ${client.id}`);
  }

  @SubscribeMessage('registerNode')
  handleNodeRegistration(
    @MessageBody() nodeInfo: NodeInfo,
    @ConnectedSocket() client: Socket
  ): { success: boolean; nodeId: string } {
    this.logger.log(`Registering node: ${nodeInfo.id} (${nodeInfo.type})`);

    nodeInfo.lastSeen = Date.now();
    nodeInfo.isActive = true;

    this.connectedNodes.set(nodeInfo.id, nodeInfo);
    this.socketToNode.set(client.id, nodeInfo.id);

    client.join(nodeInfo.type.toLowerCase());
    client.join('all');

    client.broadcast.emit('nodeJoined', nodeInfo);

    client.emit('networkStatus', {
      connectedNodes: Array.from(this.connectedNodes.values()),
      timestamp: Date.now(),
    });

    return { success: true, nodeId: nodeInfo.id };
  }

  @SubscribeMessage('blockchainMessage')
  handleBlockchainMessage(
    @MessageBody() message: SocketMessage,
    @ConnectedSocket() client: Socket
  ): { received: boolean; timestamp: number } {
    const nodeId = this.socketToNode.get(client.id);
    if (nodeId) {
      message.nodeId = nodeId;
      message.timestamp = Date.now();

      const nodeInfo = this.connectedNodes.get(nodeId);
      if (nodeInfo) {
        nodeInfo.lastSeen = Date.now();
      }
    }

    this.logger.debug(`Blockchain message from ${nodeId}: ${message.type}`);

    client.broadcast.emit('blockchainMessage', message);

    return { received: true, timestamp: Date.now() };
  }

  @SubscribeMessage('broadcastTransaction')
  handleTransactionBroadcast(
    @MessageBody() data: { transaction: any },
    @ConnectedSocket() client: Socket
  ): { broadcasted: boolean; timestamp: number } {
    const nodeId = this.socketToNode.get(client.id);
    this.logger.log(`Broadcasting transaction from node: ${nodeId}`);

    const message: SocketMessage = {
      type: 'NEW_TRANSACTION',
      data: data.transaction,
      nodeId,
      timestamp: Date.now(),
    };

    this.server.emit('blockchainMessage', message);

    return { broadcasted: true, timestamp: Date.now() };
  }

  @SubscribeMessage('broadcastBlock')
  handleBlockBroadcast(
    @MessageBody() data: { block: any },
    @ConnectedSocket() client: Socket
  ): { broadcasted: boolean; timestamp: number } {
    const nodeId = this.socketToNode.get(client.id);
    this.logger.log(`Broadcasting new block from node: ${nodeId}`);

    const message: SocketMessage = {
      type: 'NEW_BLOCK',
      data: data.block,
      nodeId,
      timestamp: Date.now(),
    };

    this.server.emit('blockchainMessage', message);

    return { broadcasted: true, timestamp: Date.now() };
  }

  @SubscribeMessage('requestMining')
  handleMiningRequest(
    @MessageBody() data: any,
    @ConnectedSocket() client: Socket
  ): { requestSent: boolean; timestamp: number } {
    const nodeId = this.socketToNode.get(client.id);
    this.logger.log(`Mining request from node: ${nodeId}`);

    const message: SocketMessage = {
      type: 'MINING_REQUEST',
      data,
      nodeId,
      timestamp: Date.now(),
    };

    this.server.to('mining').emit('blockchainMessage', message);

    return { requestSent: true, timestamp: Date.now() };
  }

  @SubscribeMessage('syncRequest')
  handleSyncRequest(
    @MessageBody() data: any,
    @ConnectedSocket() client: Socket
  ): { syncRequested: boolean; timestamp: number } {
    const nodeId = this.socketToNode.get(client.id);
    this.logger.log(`Sync request from node: ${nodeId}`);

    const message: SocketMessage = {
      type: 'SYNC_REQUEST',
      data,
      nodeId,
      timestamp: Date.now(),
    };

    client.broadcast.emit('blockchainMessage', message);

    return { syncRequested: true, timestamp: Date.now() };
  }

  getConnectedNodes(): NodeInfo[] {
    return Array.from(this.connectedNodes.values());
  }

  getMiningNodes(): NodeInfo[] {
    return Array.from(this.connectedNodes.values()).filter(
      (node) => node.type === 'MINING'
    );
  }

  getRegularNodes(): NodeInfo[] {
    return Array.from(this.connectedNodes.values()).filter(
      (node) => node.type === 'REGULAR'
    );
  }

  broadcastToAll(message: SocketMessage): void {
    this.server.emit('blockchainMessage', message);
  }

  broadcastToMiningNodes(message: SocketMessage): void {
    this.server.to('mining').emit('blockchainMessage', message);
  }

  broadcastToRegularNodes(message: SocketMessage): void {
    this.server.to('regular').emit('blockchainMessage', message);
  }
}
