import { Injectable, Logger } from '@nestjs/common';
import { Block } from './block.entity';
import { Transaction } from '@blockchain-network/shared-types';

@Injectable()
export class BlockchainService {
  public chain: Block[];
  public difficulty: number;
  public pendingTransactions: Transaction[];
  public miningReward: number;
  private targetBlockTime: number;

  constructor() {
    this.chain = [this.createGenesisBlock()];
    this.difficulty = 2;
    this.pendingTransactions = [];
    this.miningReward = 100;
    this.targetBlockTime = 30;
  }

  createGenesisBlock(): Block {
    const genesisTransactions: Transaction[] = [
      {
        id: 'genesis',
        fromAddress: null,
        toAddress: 'genesis',
        amount: 0,
        timestamp: Date.now(),
      },
    ];
    return new Block(0, genesisTransactions, '0', 0, 'genesis');
  }

  getLatestBlock(): Block {
    return this.chain[this.chain.length - 1];
  }

  addTransaction(transaction: Transaction): boolean {
    if (!this.isValidTransaction(transaction)) {
      return false;
    }

    if (!transaction.id) {
      transaction.id = this.generateTransactionId();
    }
    transaction.timestamp = Date.now();

    const exists = this.pendingTransactions.some(
      (t) => t.id === transaction.id
    );
    if (!exists) {
      this.pendingTransactions.push(transaction);
      return true;
    }

    return false;
  }

  createBlockForMining(minerAddress: string): Block {
    const rewardTransaction: Transaction = {
      id: this.generateTransactionId(),
      fromAddress: null,
      toAddress: minerAddress,
      amount: this.miningReward,
      timestamp: Date.now(),
    };

    const maxTransactions = 100;
    const transactions = [
      ...this.pendingTransactions.slice(0, maxTransactions - 1),
      rewardTransaction,
    ];

    this.adjustDifficulty();

    return new Block(
      this.chain.length,
      transactions,
      this.getLatestBlock().hash,
      this.difficulty,
      minerAddress
    );
  }

  addMinedBlock(minedBlock: Block): boolean {
    if (!this.isValidNewBlock(minedBlock, this.getLatestBlock())) {
      Logger.log('Invalid block rejected');
      return false;
    }

    this.chain.push(minedBlock);

    const minedTransactionIds = minedBlock.transactions
      .map((t) => t.id)
      .filter((id) => id !== undefined);

    this.pendingTransactions = this.pendingTransactions.filter((t) => {
      if (t.id) {
        return !minedTransactionIds.includes(t.id);
      }
      return;
    });

    Logger.log(`Block ${minedBlock.index} added to chain`);
    return true;
  }

  isValidNewBlock(newBlock: Block, previousBlock: Block): boolean {
    if (previousBlock.index + 1 !== newBlock.index) {
      Logger.log('Invalid index');
      return false;
    }

    if (previousBlock.hash !== newBlock.previousHash) {
      Logger.log('Invalid previous hash');
      return false;
    }

    if (newBlock.calculateHash() !== newBlock.hash) {
      Logger.log('Invalid hash');
      return false;
    }

    const target = Array(this.difficulty + 1).join('0');
    if (newBlock.hash.substring(0, this.difficulty) !== target) {
      Logger.log('Block not properly mined');
      return false;
    }

    for (const transaction of newBlock.transactions) {
      if (transaction.fromAddress && !this.isValidTransaction(transaction)) {
        Logger.log('Invalid transaction in block');
        return false;
      }
    }

    return true;
  }

  private isValidTransaction(transaction: Transaction): boolean {
    if (!transaction.toAddress || transaction.amount <= 0) {
      return false;
    }

    if (transaction.fromAddress) {
      const balance = this.getBalance(transaction.fromAddress);

      if ((balance || 100) < transaction.amount) {
        return false;
      }
    }

    return true;
  }

  getBalance(address: string): number {
    let balance = 0;

    for (const block of this.chain) {
      for (const trans of block.transactions) {
        if (trans.fromAddress === address) {
          balance -= trans.amount;
        }
        if (trans.toAddress === address) {
          balance += trans.amount;
        }
      }
    }

    return balance;
  }

  isChainValid(): boolean {
    for (let i = 1; i < this.chain.length; i++) {
      const currentBlock = this.chain[i];
      const previousBlock = this.chain[i - 1];

      if (currentBlock.hash !== currentBlock.calculateHash()) {
        return false;
      }

      if (currentBlock.previousHash !== previousBlock.hash) {
        return false;
      }
    }
    return true;
  }

  replaceChain(newChain: any[]): boolean {
    if (newChain.length <= this.chain.length) {
      Logger.log('Received chain is not longer than current chain');
      return false;
    }

    if (!this.isValidChain(newChain)) {
      Logger.log('Received chain is not valid');
      return false;
    }

    Logger.log('Replacing current chain with received chain');
    this.chain = newChain.map((blockData) => Block.fromJSON(blockData));

    this.updatePendingTransactions();

    return true;
  }

  private isValidChain(chain: any[]): boolean {
    const genesisBlock = this.createGenesisBlock();
    if (JSON.stringify(chain[0]) !== JSON.stringify(genesisBlock.toJSON())) {
      Logger.log('Invalid genesis block');
      return false;
    }

    for (let i = 1; i < chain.length; i++) {
      const currentBlock = Block.fromJSON(chain[i]);
      const previousBlock = Block.fromJSON(chain[i - 1]);

      if (!this.isValidNewBlock(currentBlock, previousBlock)) {
        return false;
      }
    }
    return true;
  }

  private adjustDifficulty(): void {
    if (this.chain.length < 2) return;

    const latestBlock = this.getLatestBlock();
    const previousBlock = this.chain[this.chain.length - 2];
    const timeTaken = (latestBlock.timestamp - previousBlock.timestamp) / 1000;

    if (timeTaken < this.targetBlockTime / 2) {
      this.difficulty++;
      Logger.log(`Difficulty increased to ${this.difficulty}`);
    } else if (timeTaken > this.targetBlockTime * 2) {
      this.difficulty = Math.max(1, this.difficulty - 1);
      Logger.log(`Difficulty decreased to ${this.difficulty}`);
    }
  }

  private updatePendingTransactions(): void {
    const chainTransactionIds = new Set<string>();

    for (const block of this.chain) {
      for (const transaction of block.transactions) {
        if (transaction.id) {
          chainTransactionIds.add(transaction.id);
        }
      }
    }

    this.pendingTransactions = this.pendingTransactions.filter(
      (t) => t.id && !chainTransactionIds.has(t.id)
    );
  }

  private generateTransactionId(): string {
    return `tx_${Date.now()}_${Math.random().toString(36).substring(2)}`;
  }

  getNetworkStats() {
    const averageBlockTime = this.calculateAverageBlockTime();
    const networkHashRate = this.estimateHashRate();

    return {
      chainLength: this.chain.length,
      difficulty: this.difficulty,
      pendingTransactions: this.pendingTransactions.length,
      averageBlockTime,
      networkHashRate,
      miningReward: this.miningReward,
    };
  }

  private calculateAverageBlockTime(): number {
    if (this.chain.length < 2) return 0;

    let totalTime = 0;
    const blocks = Math.min(10, this.chain.length - 1);

    for (let i = this.chain.length - blocks; i < this.chain.length; i++) {
      const current = this.chain[i];
      const previous = this.chain[i - 1];
      totalTime += current.timestamp - previous.timestamp;
    }

    return totalTime / blocks / 1000;
  }

  private estimateHashRate(): number {
    const avgBlockTime = this.calculateAverageBlockTime();
    if (avgBlockTime === 0) return 0;

    return Math.pow(2, this.difficulty) / avgBlockTime;
  }
}
