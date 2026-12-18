import { Injectable, Logger } from '@nestjs/common';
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
  TryAgainError,
} from './wallet.errors.js';
import { WalletRepository } from './wallet.repository.js';

const READ_COMMITTED = {
  isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
};

@Injectable()
export class WalletService {
  private readonly logger = new Logger(WalletService.name);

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

    return this.debit(async (tx) => {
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
    });
  }

  transfer(fromId: number, toId: number, amount: Prisma.Decimal) {
    assertPositive(amount);
    if (fromId === toId) {
      throw new InvalidOperationError('Cannot transfer to the same account');
    }

    return this.debit(async (tx) => {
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
    });
  }

  // When this times out, nothing has been written and the client can retry:
  // P2028 is no free connection within maxWait or an expired transaction,
  // 55P03 is lock_timeout on the account row.
  private async debit<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    try {
      return await this.prisma.$transaction(fn, READ_COMMITTED);
    } catch (error) {
      if (isTimeout(error)) {
        // A database that stopped answering ends up here too
        this.logger.warn(error.message);
        throw new TryAgainError();
      }
      throw error;
    }
  }

  // Only the debited account is locked. FOR NO KEY UPDATE doesn't conflict
  // with the KEY SHARE lock the foreign key check takes on insert, so
  // transfers going in opposite directions don't deadlock. Without
  // lock_timeout a stuck lock would keep the connection busy even after
  // Prisma's 5 s transaction timeout.
  private async lockAccount(tx: Prisma.TransactionClient, accountId: number) {
    await tx.$executeRaw`SET LOCAL lock_timeout = '2s'`;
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

function isTimeout(
  error: unknown,
): error is Prisma.PrismaClientKnownRequestError {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) {
    return false;
  }
  const adapterError = error.meta?.driverAdapterError as
    { cause?: { code?: string } } | undefined;
  return error.code === 'P2028' || adapterError?.cause?.code === '55P03';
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
