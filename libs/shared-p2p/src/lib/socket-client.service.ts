import { Injectable, Logger } from '@nestjs/common';
import { io, Socket } from 'socket.io-client';
import { SocketMessage, NodeInfo } from '@blockchain-network/shared-types';
import { Observable, Subject } from 'rxjs';

@Injectable()
export class SocketClientService {
  private socket!: Socket;
  private messageSubject = new Subject<SocketMessage>();
  private nodeInfo!: NodeInfo;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;

  constructor() {}

  connect(serverUrl: string, nodeInfo: NodeInfo): Promise<boolean> {
    return new Promise((resolve, reject) => {
      this.nodeInfo = nodeInfo;

      Logger.log(`Connecting to ${serverUrl} as ${nodeInfo.type} node`);

      this.socket = io(serverUrl, {
        transports: ['websocket', 'polling'],
        timeout: 5000,
        reconnection: true,
        reconnectionAttempts: this.maxReconnectAttempts,
        reconnectionDelay: 2000,
      });

      this.socket.on('connect', () => {
        Logger.log(`Connected to server: ${serverUrl}`);
        this.reconnectAttempts = 0;

        this.socket.emit('registerNode', this.nodeInfo, (response: any) => {
          if (response.success) {
            Logger.log(`Node registered successfully: ${response.nodeId}`);
            resolve(true);
          } else {
            Logger.error('Failed to register node');
            reject(new Error('Node registration failed'));
          }
        });
      });

      this.socket.on('connect_error', (error) => {
        Logger.error(`Connection error: ${error.message}`);
        this.reconnectAttempts++;

        if (this.reconnectAttempts >= this.maxReconnectAttempts) {
          reject(error);
        }
      });

      this.socket.on('disconnect', (reason) => {
        Logger.log(`Disconnected from server: ${reason}`);
      });

      this.setupMessageHandlers();
    });
  }

  private setupMessageHandlers(): void {
    this.socket.on('blockchainMessage', (message: SocketMessage) => {
      Logger.log(`Received message: ${message.type} from ${message.nodeId}`);
      this.messageSubject.next(message);
    });

    this.socket.on('nodeJoined', (nodeInfo: NodeInfo) => {
      Logger.log(`New node joined: ${nodeInfo.id} (${nodeInfo.type})`);
    });

    this.socket.on('nodeDisconnected', (data: { nodeId: string }) => {
      Logger.log(`Node disconnected: ${data.nodeId}`);
    });

    this.socket.on('networkStatus', (data: { connectedNodes: NodeInfo[] }) => {
      Logger.log(
        `Network status: ${data.connectedNodes.length} nodes connected`
      );
    });
  }

  sendMessage(message: SocketMessage): Promise<any> {
    return new Promise((resolve, reject) => {
      if (!this.socket || !this.socket.connected) {
        reject(new Error('Not connected to server'));
        return;
      }

      this.socket.emit('blockchainMessage', message, (response: any) => {
        resolve(response);
      });
    });
  }

  broadcastTransaction(transaction: any): Promise<any> {
    return new Promise((resolve, reject) => {
      if (!this.socket || !this.socket.connected) {
        reject(new Error('Not connected to server'));
        return;
      }

      this.socket.emit(
        'broadcastTransaction',
        { transaction },
        (response: any) => {
          resolve(response);
        }
      );
    });
  }

  broadcastBlock(block: any): Promise<any> {
    return new Promise((resolve, reject) => {
      if (!this.socket || !this.socket.connected) {
        reject(new Error('Not connected to server'));
        return;
      }

      this.socket.emit('broadcastBlock', { block }, (response: any) => {
        resolve(response);
      });
    });
  }

  requestMining(data: any): Promise<any> {
    return new Promise((resolve, reject) => {
      if (!this.socket || !this.socket.connected) {
        reject(new Error('Not connected to server'));
        return;
      }

      this.socket.emit('requestMining', data, (response: any) => {
        resolve(response);
      });
    });
  }

  requestSync(): Promise<any> {
    return new Promise((resolve, reject) => {
      if (!this.socket || !this.socket.connected) {
        reject(new Error('Not connected to server'));
        return;
      }

      const syncMessage: SocketMessage = {
        type: 'SYNC_REQUEST',
        timestamp: Date.now(),
      };

      this.socket.emit('syncRequest', syncMessage, (response: any) => {
        resolve(response);
      });
    });
  }

  getMessages(): Observable<SocketMessage> {
    return this.messageSubject.asObservable();
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
    }
  }

  isConnected(): boolean {
    return this.socket && this.socket.connected;
  }

  getNodeInfo(): NodeInfo {
    return this.nodeInfo;
  }
}
