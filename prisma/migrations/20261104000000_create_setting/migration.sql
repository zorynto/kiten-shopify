-- CreateTable
CREATE TABLE "Setting" (
    "shop" TEXT NOT NULL PRIMARY KEY,
    "apiKeySealed" TEXT,
    "rps" INTEGER NOT NULL DEFAULT 2,
    "reviewBelow" INTEGER NOT NULL DEFAULT 4,
    "autoTag" BOOLEAN NOT NULL DEFAULT true,
    "writeMetafields" BOOLEAN NOT NULL DEFAULT true,
    "lastError" TEXT,
    "lastErrorAt" DATETIME,
    "updatedAt" DATETIME NOT NULL
);
