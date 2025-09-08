import { Transaction, Block as IBlock } from '@blockchain-network/shared-types';
import { Logger } from '@nestjs/common';
import * as crypto from 'crypto';

export class Block implements IBlock {
  public index: number;
  public timestamp: number;
  public transactions: Transaction[];
  public previousHash: string;
  public hash: string;
  public nonce: number;
  public difficulty: number;
  public miner?: string;

  constructor(
    index: number,
    transactions: Transaction[],
    previousHash: string,
    difficulty: number = 2,
    miner?: string
  ) {
    this.index = index;
    this.timestamp = Date.now();
    this.transactions = transactions;
    this.previousHash = previousHash;
    this.difficulty = difficulty;
    this.miner = miner;
    this.nonce = 0;
    this.hash = this.calculateHash();
  }

  calculateHash(): string {
    return crypto
      .createHash('sha256')
      .update(
        this.index +
          this.previousHash +
          this.timestamp +
          JSON.stringify(this.transactions) +
          this.nonce +
          (this.miner || '')
      )
      .digest('hex');
  }

  async mineBlock(difficulty: number): Promise<void> {
    const target = Array(difficulty + 1).join('0');
    const startTime = Date.now();

    return new Promise((resolve) => {
      const mine = () => {
        if (this.hash.substring(0, difficulty) !== target) {
          this.nonce++;
          this.hash = this.calculateHash();

          setImmediate(mine);
        } else {
          const miningTime = Date.now() - startTime;
          Logger.log(
            `Block ${this.index} mined by ${
              this.miner || 'unknown'
            } in ${miningTime}ms`
          );
          Logger.log(`Hash: ${this.hash}, Nonce: ${this.nonce}`);
          resolve();
        }
      };

      mine();
    });
  }

  static fromJSON(data: any): Block {
    const block = new Block(
      data.index,
      data.transactions,
      data.previousHash,
      data.difficulty,
      data.miner
    );
    block.timestamp = data.timestamp;
    block.hash = data.hash;
    block.nonce = data.nonce;
    return block;
  }

  toJSON(): any {
    return {
      index: this.index,
      timestamp: this.timestamp,
      transactions: this.transactions,
      previousHash: this.previousHash,
      hash: this.hash,
      nonce: this.nonce,
      difficulty: this.difficulty,
      miner: this.miner,
    };
  }
}
