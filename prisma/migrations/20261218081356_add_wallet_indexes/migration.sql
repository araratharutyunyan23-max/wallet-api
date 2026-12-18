-- CreateIndex
CREATE INDEX "accounts_user_id_idx" ON "accounts"("user_id");

-- CreateIndex
CREATE INDEX "transactions_account_from_created_at_idx" ON "transactions"("account_from", "created_at");

-- CreateIndex
CREATE INDEX "transactions_account_to_created_at_idx" ON "transactions"("account_to", "created_at");

-- CreateIndex
CREATE INDEX "transactions_parent_id_idx" ON "transactions"("parent_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_name_key" ON "users"("name");
