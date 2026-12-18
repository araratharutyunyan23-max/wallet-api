import { ArgumentsHost, Catch } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { GqlContextType } from '@nestjs/graphql';

// Nest logs every exception thrown in a resolver with a stack trace, the
// expected ones like INSUFFICIENT_FUNDS included. Exceptions from resolvers
// go straight to Apollo instead; formatError logs the unexpected ones once.
@Catch()
export class GraphQLExceptionFilter extends BaseExceptionFilter {
  catch(exception: Error, host: ArgumentsHost) {
    if (host.getType<GqlContextType>() === 'graphql') {
      throw exception;
    }
    super.catch(exception, host);
  }
}
