import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { MonthlyStats } from './models/monthly-stats.model.js';
import { Transaction } from './models/transaction.model.js';

type Db = PrismaService | Prisma.TransactionClient;

export interface Balance {
  balance: Prisma.Decimal;
  available: Prisma.Decimal;
}

@Injectable()
export class WalletRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findUserByName(name: string) {
    // Postgres text can't contain \0: no user has such a name, and the
    // query would fail with an encoding error
    if (name.includes('\0')) {
      return null;
    }
    return this.prisma.user.findUnique({ where: { name } });
  }

  async accountsByUser(userIds: readonly number[]) {
    const accounts = await this.prisma.account.findMany({
      where: { userId: { in: [...userIds] } },
      orderBy: { id: 'asc' },
    });
    return Map.groupBy(accounts, (account) => account.userId);
  }

  /**
   * balance: completed money in minus completed money out.
   * available: balance minus outgoing holds that no child transaction has
   * captured or released yet. Incoming holds are not counted as money.
   */
  async balances(
    accountIds: readonly number[],
    db: Db = this.prisma,
  ): Promise<Map<number, Balance>> {
    const ids = [...accountIds];
    const rows = await db.$queryRaw<
      { id: number; balance: Prisma.Decimal; held: Prisma.Decimal }[]
    >`
      SELECT a.id,
             COALESCE(credit.total, 0) - COALESCE(debit.total, 0) AS balance,
             COALESCE(hold.total, 0) AS held
      FROM accounts a
      LEFT JOIN (
        SELECT account_to AS account_id, SUM(amount) AS total
        FROM transactions
        WHERE status = 'COMPLETED' AND account_to = ANY(${ids})
        GROUP BY account_to
      ) credit ON credit.account_id = a.id
      LEFT JOIN (
        SELECT account_from AS account_id, SUM(amount) AS total
        FROM transactions
        WHERE status = 'COMPLETED' AND account_from = ANY(${ids})
        GROUP BY account_from
      ) debit ON debit.account_id = a.id
      LEFT JOIN (
        SELECT h.account_from AS account_id, SUM(h.amount) AS total
        FROM transactions h
        WHERE h.status = 'HELD'
          AND h.account_from = ANY(${ids})
          AND NOT EXISTS (
            SELECT 1 FROM transactions c
            WHERE c.parent_id = h.id AND c.status IN ('COMPLETED', 'FAILED')
          )
        GROUP BY h.account_from
      ) hold ON hold.account_id = a.id
      WHERE a.id = ANY(${ids})`;

    return new Map(
      rows.map((row) => [
        row.id,
        { balance: row.balance, available: row.balance.minus(row.held) },
      ]),
    );
  }

  async transactions(accountIds: readonly number[], limit: number) {
    const rows = await this.prisma.$queryRaw<
      (Transaction & { accountId: number })[]
    >`
      SELECT a.id AS "accountId",
             t.id,
             t.account_from AS "fromAccountId",
             t.account_to AS "toAccountId",
             t.amount,
             t.status::text AS status,
             t.parent_id AS "parentId",
             t.created_at AS "createdAt"
      FROM accounts a
      CROSS JOIN LATERAL (
        SELECT *
        FROM transactions
        WHERE account_from = a.id OR account_to = a.id
        ORDER BY created_at DESC, id DESC
        LIMIT ${limit}
      ) t
      WHERE a.id = ANY(${[...accountIds]})
      ORDER BY a.id, t.created_at DESC, t.id DESC`;

    return Map.groupBy(rows, (row) => row.accountId);
  }

  /**
   * Income and expense per UTC month and currency. Only completed money
   * that crosses the user's boundary counts: transfers between the user's
   * own accounts are skipped. A refund or chargeback points at what it
   * reverses through parent_id (sometimes over several hops), and the first
   * transaction of that chain decides whether it adjusts income or expense.
   * So a refund lowers expense instead of showing up as income.
   */
  async monthlyStats(userIds: readonly number[]) {
    const rows = await this.prisma.$queryRaw<
      (MonthlyStats & { userId: number })[]
    >`
      WITH RECURSIVE moves AS (
        SELECT t.id, t.parent_id, t.amount, t.created_at,
               own.user_id, own.currency,
               own.id = t.account_to AS incoming
        FROM transactions t
        JOIN accounts own ON own.id IN (t.account_from, t.account_to)
        LEFT JOIN accounts other ON other.id =
          CASE WHEN own.id = t.account_to THEN t.account_from ELSE t.account_to END
        WHERE t.status = 'COMPLETED'
          AND own.user_id = ANY(${[...userIds]})
          AND other.user_id IS DISTINCT FROM own.user_id
      ),
      chain AS (
        SELECT DISTINCT id AS move_id, id, parent_id, 0 AS depth FROM moves
        UNION ALL
        SELECT c.move_id, p.id, p.parent_id, c.depth + 1
        FROM chain c
        JOIN transactions p ON p.id = c.parent_id
        WHERE c.depth < 20
      ),
      origin AS (
        SELECT DISTINCT ON (c.move_id) c.move_id, t.account_to
        FROM chain c
        JOIN transactions t ON t.id = c.id
        ORDER BY c.move_id, c.depth DESC
      ),
      classified AS (
        SELECT m.*,
               EXISTS (
                 SELECT 1 FROM accounts a
                 WHERE a.id = o.account_to AND a.user_id = m.user_id
               ) AS is_income
        FROM moves m
        JOIN origin o ON o.move_id = m.id
      )
      SELECT user_id AS "userId",
             to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM') AS month,
             currency,
             COALESCE(SUM(CASE WHEN incoming THEN amount ELSE -amount END)
               FILTER (WHERE is_income), 0) AS income,
             COALESCE(SUM(CASE WHEN incoming THEN -amount ELSE amount END)
               FILTER (WHERE NOT is_income), 0) AS expense,
             COUNT(*)::int AS count
      FROM classified
      GROUP BY user_id, month, currency
      ORDER BY user_id, month, currency`;

    return Map.groupBy(rows, (row) => row.userId);
  }
}
