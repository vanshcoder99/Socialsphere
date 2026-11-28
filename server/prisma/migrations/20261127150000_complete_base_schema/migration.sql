-- Capture columns and indexes that were present in the schema but missing from older migrations.
ALTER TABLE "Tweet" ADD COLUMN IF NOT EXISTS "views" INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS "Block_blockedId_idx" ON "Block"("blockedId");
CREATE INDEX IF NOT EXISTS "Follow_followingId_idx" ON "Follow"("followingId");
CREATE INDEX IF NOT EXISTS "Like_tweetId_idx" ON "Like"("tweetId");
CREATE INDEX IF NOT EXISTS "Notification_userId_createdAt_idx" ON "Notification"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "Notification_userId_read_idx" ON "Notification"("userId", "read");
CREATE INDEX IF NOT EXISTS "RefreshToken_userId_idx" ON "RefreshToken"("userId");
CREATE INDEX IF NOT EXISTS "Retweet_tweetId_idx" ON "Retweet"("tweetId");
CREATE INDEX IF NOT EXISTS "Tweet_authorId_createdAt_idx" ON "Tweet"("authorId", "createdAt");
CREATE INDEX IF NOT EXISTS "Tweet_parentTweetId_createdAt_idx" ON "Tweet"("parentTweetId", "createdAt");
CREATE INDEX IF NOT EXISTS "TweetHashtag_hashtagId_idx" ON "TweetHashtag"("hashtagId");
