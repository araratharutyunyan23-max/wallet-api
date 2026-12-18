import { GraphQLError } from 'graphql';

export class AccountNotFoundError extends GraphQLError {
  constructor(accountId: number) {
    super(`Account ${accountId} not found`, {
      extensions: { code: 'ACCOUNT_NOT_FOUND' },
    });
  }
}

export class InsufficientFundsError extends GraphQLError {
  constructor(accountId: number) {
    super(`Not enough available funds on account ${accountId}`, {
      extensions: { code: 'INSUFFICIENT_FUNDS' },
    });
  }
}

export class CurrencyMismatchError extends GraphQLError {
  constructor(from: string, to: string) {
    super(`Cannot transfer between ${from} and ${to} accounts`, {
      extensions: { code: 'CURRENCY_MISMATCH' },
    });
  }
}

export class TryAgainError extends GraphQLError {
  constructor() {
    super('The account or the database is busy, nothing was changed', {
      extensions: { code: 'TRY_AGAIN' },
    });
  }
}

export class InvalidOperationError extends GraphQLError {
  constructor(message: string) {
    super(message, { extensions: { code: 'BAD_USER_INPUT' } });
  }
}
