import { pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { updatedAtColumn } from './helpers';
import { users } from './identity';

export const oauthConfiguration = pgTable('oauth_configuration', {
  provider: text('provider', { enum: ['github', 'google', 'microsoft'] }).primaryKey(),
  client_id: text('client_id').notNull(),
  encrypted_secret: text('encrypted_secret').notNull(),
  updated_by: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
  updated_at: updatedAtColumn(),
});
