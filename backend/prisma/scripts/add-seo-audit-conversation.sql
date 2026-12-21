BEGIN;

CREATE TABLE IF NOT EXISTS "SeoAuditConversation" (
    "id" SERIAL PRIMARY KEY,
    "userId" INTEGER NOT NULL,
    "url" TEXT NOT NULL,
    "report" JSONB NOT NULL,
    "evidence" JSONB NOT NULL,
    "activity" JSONB NOT NULL,
    "turns" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SeoAuditConversation_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "SeoAuditConversation_userId_id_idx"
    ON "SeoAuditConversation" ("userId", "id");

COMMIT;
