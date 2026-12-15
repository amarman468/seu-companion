-- AlterTable
ALTER TABLE "Post" ADD COLUMN     "views" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "QuestionPaper" (
    "id" TEXT NOT NULL,
    "uploaderId" TEXT NOT NULL,
    "courseCode" TEXT NOT NULL,
    "courseTitle" TEXT,
    "departmentCode" TEXT,
    "facultyName" TEXT,
    "facultyInitials" TEXT,
    "examType" TEXT NOT NULL DEFAULT 'Midterm',
    "semester" TEXT NOT NULL DEFAULT 'Fall 2026',
    "title" TEXT NOT NULL,
    "notes" TEXT,
    "externalUrl" TEXT,
    "downloads" INTEGER NOT NULL DEFAULT 0,
    "isApproved" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QuestionPaper_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestionPaperFile" (
    "id" TEXT NOT NULL,
    "paperId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuestionPaperFile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CodeSnippet" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "language" TEXT NOT NULL DEFAULT 'cpp',
    "code" TEXT NOT NULL,
    "authorName" TEXT,
    "views" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CodeSnippet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CampusChatMessage" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "room" TEXT NOT NULL DEFAULT 'general',
    "content" TEXT NOT NULL,
    "likes" INTEGER NOT NULL DEFAULT 0,
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CampusChatMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CampusChatLike" (
    "id" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CampusChatLike_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketplaceItem" (
    "id" TEXT NOT NULL,
    "sellerId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "priceBdt" INTEGER NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'Books & Notes',
    "condition" TEXT NOT NULL DEFAULT 'Used',
    "shopName" TEXT,
    "contactInfo" TEXT NOT NULL,
    "imageUrl" TEXT,
    "isSold" BOOLEAN NOT NULL DEFAULT false,
    "isApproved" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketplaceItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "QuestionPaper_courseCode_isApproved_idx" ON "QuestionPaper"("courseCode", "isApproved");

-- CreateIndex
CREATE INDEX "QuestionPaper_departmentCode_isApproved_idx" ON "QuestionPaper"("departmentCode", "isApproved");

-- CreateIndex
CREATE INDEX "QuestionPaper_isApproved_createdAt_idx" ON "QuestionPaper"("isApproved", "createdAt");

-- CreateIndex
CREATE INDEX "QuestionPaper_uploaderId_idx" ON "QuestionPaper"("uploaderId");

-- CreateIndex
CREATE INDEX "QuestionPaperFile_paperId_sortOrder_idx" ON "QuestionPaperFile"("paperId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "CodeSnippet_slug_key" ON "CodeSnippet"("slug");

-- CreateIndex
CREATE INDEX "CodeSnippet_expiresAt_idx" ON "CodeSnippet"("expiresAt");

-- CreateIndex
CREATE INDEX "CodeSnippet_createdAt_idx" ON "CodeSnippet"("createdAt");

-- CreateIndex
CREATE INDEX "CampusChatMessage_room_isDeleted_createdAt_idx" ON "CampusChatMessage"("room", "isDeleted", "createdAt");

-- CreateIndex
CREATE INDEX "CampusChatMessage_userId_createdAt_idx" ON "CampusChatMessage"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "CampusChatLike_userId_idx" ON "CampusChatLike"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "CampusChatLike_messageId_userId_key" ON "CampusChatLike"("messageId", "userId");

-- CreateIndex
CREATE INDEX "MarketplaceItem_isApproved_isSold_createdAt_idx" ON "MarketplaceItem"("isApproved", "isSold", "createdAt");

-- CreateIndex
CREATE INDEX "MarketplaceItem_category_isApproved_idx" ON "MarketplaceItem"("category", "isApproved");

-- CreateIndex
CREATE INDEX "MarketplaceItem_sellerId_idx" ON "MarketplaceItem"("sellerId");

-- AddForeignKey
ALTER TABLE "QuestionPaper" ADD CONSTRAINT "QuestionPaper_uploaderId_fkey" FOREIGN KEY ("uploaderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionPaperFile" ADD CONSTRAINT "QuestionPaperFile_paperId_fkey" FOREIGN KEY ("paperId") REFERENCES "QuestionPaper"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampusChatMessage" ADD CONSTRAINT "CampusChatMessage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampusChatLike" ADD CONSTRAINT "CampusChatLike_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "CampusChatMessage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampusChatLike" ADD CONSTRAINT "CampusChatLike_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketplaceItem" ADD CONSTRAINT "MarketplaceItem_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

