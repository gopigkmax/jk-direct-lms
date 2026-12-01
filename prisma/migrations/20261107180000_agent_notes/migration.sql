-- CreateTable
CREATE TABLE "agent_note" (
    "id" INTEGER NOT NULL,
    "version" INTEGER NOT NULL,
    "sourceUpdated" TIMESTAMP(3) NOT NULL,
    "ownerEmail" TEXT,
    "visibility" TEXT NOT NULL,
    "place" TEXT NOT NULL,
    "placeResource" TEXT,
    "recordId" TEXT,
    "state" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "notifiedKey" TEXT,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "agent_note_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agent_note_read" (
    "noteId" INTEGER NOT NULL,
    "email" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "readAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "agent_note_read_pkey" PRIMARY KEY ("noteId","email")
);

-- CreateIndex
CREATE INDEX "agent_note_place_recordId_idx" ON "agent_note"("place", "recordId");

-- CreateIndex
CREATE INDEX "agent_note_sourceUpdated_idx" ON "agent_note"("sourceUpdated");

-- AddForeignKey
ALTER TABLE "agent_note_read" ADD CONSTRAINT "agent_note_read_noteId_fkey" FOREIGN KEY ("noteId") REFERENCES "agent_note"("id") ON DELETE CASCADE ON UPDATE CASCADE;
