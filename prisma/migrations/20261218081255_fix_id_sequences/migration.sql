-- The seed migration inserts rows with explicit ids, so the SERIAL sequences
-- were left at 1 and the first insert after it failed with a duplicate key.
SELECT setval(pg_get_serial_sequence('"users"', 'id'), COALESCE(MAX("id"), 0) + 1, false) FROM "users";
SELECT setval(pg_get_serial_sequence('"accounts"', 'id'), COALESCE(MAX("id"), 0) + 1, false) FROM "accounts";
SELECT setval(pg_get_serial_sequence('"transactions"', 'id'), COALESCE(MAX("id"), 0) + 1, false) FROM "transactions";
