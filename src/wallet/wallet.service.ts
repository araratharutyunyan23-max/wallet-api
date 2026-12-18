import { Injectable } from '@nestjs/common';
import {
  Prisma,
  type Transaction as TransactionRow,
  TransactionStatus,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { Transaction } from './models/transaction.model.js';
import {
  AccountNotFoundError,
  CurrencyMismatchError,
  InsufficientFundsError,
  InvalidOperationError,
} from './wallet.errors.js';
import { WalletRepository } from './wallet.repository.js';

const READ_COMMITTED = {
  isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
};

@Injectable()
export class WalletService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly wallet: WalletRepository,
  ) {}

  async deposit(accountId: number, amount: Prisma.Decimal) {
    assertPositive(amount);
    const account = await this.prisma.account.findUnique({
      where: { id: accountId },
    });
    if (!account) {
      throw new AccountNotFoundError(accountId);
    }

    const row = await this.prisma.transaction.create({
      data: {
        accountToId: accountId,
        amount,
        status: TransactionStatus.COMPLETED,
      },
    });
    return toTransaction(row);
  }

  withdraw(accountId: number, amount: Prisma.Decimal) {
    assertPositive(amount);

    return this.prisma.$transaction(async (tx) => {
      await this.lockAccount(tx, accountId);
      await this.ensureAvailable(tx, accountId, amount);

      const row = await tx.transaction.create({
        data: {
          accountFromId: accountId,
          amount,
          status: TransactionStatus.COMPLETED,
        },
      });
      return toTransaction(row);
    }, READ_COMMITTED);
  }

  transfer(fromId: number, toId: number, amount: Prisma.Decimal) {
    assertPositive(amount);
    if (fromId === toId) {
      throw new InvalidOperationError('Cannot transfer to the same account');
    }

    return this.prisma.$transaction(async (tx) => {
      const from = await this.lockAccount(tx, fromId);
      const to = await tx.account.findUnique({ where: { id: toId } });
      if (!to) {
        throw new AccountNotFoundError(toId);
      }
      if (to.currency !== from.currency) {
        throw new CurrencyMismatchError(from.currency, to.currency);
      }
      await this.ensureAvailable(tx, fromId, amount);

      const row = await tx.transaction.create({
        data: {
          accountFromId: fromId,
          accountToId: toId,
          amount,
          status: TransactionStatus.COMPLETED,
        },
      });
      return toTransaction(row);
    }, READ_COMMITTED);
  }

  // Only the debited account is locked. FOR NO KEY UPDATE doesn't conflict
  // with the KEY SHARE lock the foreign key check takes on insert, so
  // transfers going in opposite directions don't deadlock.
  private async lockAccount(tx: Prisma.TransactionClient, accountId: number) {
    const [account] = await tx.$queryRaw<{ id: number; currency: string }[]>`
      SELECT id, currency FROM accounts WHERE id = ${accountId} FOR NO KEY UPDATE`;
    if (!account) {
      throw new AccountNotFoundError(accountId);
    }
    return account;
  }

  // Must run after the lock as a separate statement: under READ COMMITTED it
  // then sees everything committed by whoever held the lock before us.
  private async ensureAvailable(
    tx: Prisma.TransactionClient,
    accountId: number,
    amount: Prisma.Decimal,
  ) {
    const balances = await this.wallet.balances([accountId], tx);
    const available = balances.get(accountId)?.available;
    if (!available || available.lessThan(amount)) {
      throw new InsufficientFundsError(accountId);
    }
  }
}

function assertPositive(amount: Prisma.Decimal) {
  if (amount.lessThanOrEqualTo(0)) {
    throw new InvalidOperationError('Amount must be greater than zero');
  }
}

function toTransaction(row: TransactionRow): Transaction {
  return {
    id: row.id,
    fromAccountId: row.accountFromId,
    toAccountId: row.accountToId,
    amount: row.amount,
    status: row.status,
    parentId: row.parentId,
    createdAt: row.createdAt,
  };
}
