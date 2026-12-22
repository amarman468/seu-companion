-- UniChat Messenger Upgrade: replies, edits, pinned messages, multi-emoji reactions & typing/read state
ALTER TABLE "CampusChatMessage"
  ADD COLUMN IF NOT EXISTS "replyToId" TEXT,
  ADD COLUMN IF NOT EXISTS "isPinned" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "editedAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "CampusChatMessage_room_isPinned_isDeleted_idx"
  ON "CampusChatMessage"("room", "isPinned", "isDeleted");

DO $$ BEGIN
    ALTER TABLE "CampusChatMessage"
        ADD CONSTRAINT "CampusChatMessage_replyToId_fkey"
        FOREIGN KEY ("replyToId") REFERENCES "CampusChatMessage"("id")
        ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "CampusChatLike"
  ADD COLUMN IF NOT EXISTS "emoji" TEXT NOT NULL DEFAULT '❤️';

DROP INDEX IF EXISTS "CampusChatLike_messageId_userId_key";
CREATE UNIQUE INDEX IF NOT EXISTS "CampusChatLike_messageId_userId_emoji_key"
  ON "CampusChatLike"("messageId", "userId", "emoji");
CREATE INDEX IF NOT EXISTS "CampusChatLike_messageId_emoji_idx"
  ON "CampusChatLike"("messageId", "emoji");

CREATE TABLE IF NOT EXISTS "CampusChatState" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "room" TEXT NOT NULL,
    "lastReadAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "typingUntil" TIMESTAMP(3),
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CampusChatState_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CampusChatState_userId_room_key"
  ON "CampusChatState"("userId", "room");
CREATE INDEX IF NOT EXISTS "CampusChatState_room_typingUntil_idx"
  ON "CampusChatState"("room", "typingUntil");
CREATE INDEX IF NOT EXISTS "CampusChatState_lastSeenAt_idx"
  ON "CampusChatState"("lastSeenAt");

DO $$ BEGIN
    ALTER TABLE "CampusChatState"
        ADD CONSTRAINT "CampusChatState_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id")
        ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;
