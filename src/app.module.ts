import { unwrapResolverError } from '@apollo/server/errors';
import { ApolloServerPluginLandingPageLocalDefault } from '@apollo/server/plugin/landingPage/default';
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { Logger, Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { GraphQLModule } from '@nestjs/graphql';
import { GraphQLExceptionFilter } from './common/graphql-exception.filter.js';
import { HealthController } from './health.controller.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { WalletLoaders } from './wallet/wallet.loaders.js';
import { WalletModule } from './wallet/wallet.module.js';

const logger = new Logger('GraphQL');

@Module({
  imports: [
    PrismaModule,
    WalletModule,
    GraphQLModule.forRootAsync<ApolloDriverConfig>({
      driver: ApolloDriver,
      imports: [WalletModule],
      inject: [WalletLoaders],
      useFactory: (loaders: WalletLoaders) => ({
        autoSchemaFile: true,
        sortSchema: true,
        playground: false,
        // Apollo turns it off when NODE_ENV=production; the schema is the
        // API docs here and the Sandbox on /graphql needs it.
        introspection: true,
        plugins: [ApolloServerPluginLandingPageLocalDefault()],
        context: () => ({ loaders: loaders.create() }),
        // Unexpected errors (Prisma, network) go to the log, not to the client.
        formatError: (formatted, error) => {
          if (formatted.extensions?.code !== 'INTERNAL_SERVER_ERROR') {
            return formatted;
          }
          logger.error(unwrapResolverError(error));
          return { ...formatted, message: 'Internal server error' };
        },
      }),
    }),
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_FILTER, useClass: GraphQLExceptionFilter }],
})
export class AppModule {}
