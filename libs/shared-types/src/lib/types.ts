export interface Transaction {
  id?: string;
  fromAddress: string | null;
  toAddress: string;
  amount: number;
  timestamp?: number;
  signature?: string;
}

export interface Block {
  index: number;
  timestamp: number;
  transactions: Transaction[];
  previousHash: string;
  hash: string;
  nonce: number;
  difficulty: number;
  miner?: string;
}

export interface SocketMessage {
  type:
    | 'QUERY_LATEST'
    | 'QUERY_ALL'
    | 'RESPONSE_BLOCKCHAIN'
    | 'NEW_TRANSACTION'
    | 'NEW_BLOCK'
    | 'MINING_REQUEST'
    | 'MINING_RESPONSE'
    | 'NODE_REGISTER'
    | 'SYNC_REQUEST';
  data?: any;
  nodeId?: string;
  nodeType?: 'MINING' | 'REGULAR' | 'P2P';
  timestamp?: number;
}

export interface NodeInfo {
  id: string;
  type: 'MINING' | 'REGULAR' | 'P2P';
  address: string;
  httpPort: number;
  socketPort: number;
  isActive: boolean;
  lastSeen?: number;
}

export interface MiningJob {
  id: string;
  block: Block;
  difficulty: number;
  assignedTo?: string;
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED';
  createdAt: number;
  completedAt?: number;
}

export interface NetworkStats {
  totalNodes: number;
  miningNodes: number;
  regularNodes: number;
  chainLength: number;
  pendingTransactions: number;
  averageBlockTime: number;
  networkHashRate: number;
}
