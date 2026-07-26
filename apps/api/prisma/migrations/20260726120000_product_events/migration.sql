-- CreateTable
CREATE TABLE "events" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "installId" TEXT NOT NULL,
    "sessionId" TEXT,
    "client" TEXT NOT NULL,
    "appVersion" TEXT,
    "name" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "props" JSONB NOT NULL,

    CONSTRAINT "events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "events_eventId_key" ON "events"("eventId");

-- CreateIndex
CREATE INDEX "events_name_occurredAt_idx" ON "events"("name", "occurredAt");

-- CreateIndex
CREATE INDEX "events_installId_idx" ON "events"("installId");
