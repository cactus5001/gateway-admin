-- =============================================================================
-- Payment Gateway Admin — PostgreSQL DDL
-- Generated from prisma/schema.prisma for Supabase SQL API seeding.
-- Run this in the Supabase SQL Editor to create all tables.
-- =============================================================================

-- Enable CUID generation (optional — Prisma generates IDs client-side,
-- but if you need server-side defaults, install the pg_cuid extension).

CREATE TABLE IF NOT EXISTS "AdminProfile" (
    "id" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "hashedPassword" TEXT NOT NULL,
    "telegramBotToken" TEXT NOT NULL,
    "telegramUserId" TEXT NOT NULL,
    "setupCompletedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastLoginAt" TIMESTAMP(3),
    "failedLoginCount" INTEGER NOT NULL DEFAULT 0,
    "isLocked" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminProfile_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AdminProfile_email_key" UNIQUE ("email")
);

CREATE TABLE IF NOT EXISTS "TwoFaSession" (
    "id" TEXT NOT NULL,
    "adminId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "isConsumed" BOOLEAN NOT NULL DEFAULT false,
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAtIso" TEXT,

    CONSTRAINT "TwoFaSession_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "TwoFaSession_adminId_idx" ON "TwoFaSession"("adminId");

CREATE TABLE IF NOT EXISTS "Device" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "deviceName" TEXT NOT NULL,
    "deviceModel" TEXT,
    "androidVersion" TEXT,
    "pairingToken" TEXT NOT NULL,
    "pairingTokenHash" TEXT NOT NULL,
    "isPaired" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "lastHeartbeatAt" TIMESTAMP(3),
    "heartbeatIntervalSeconds" INTEGER NOT NULL DEFAULT 30,
    "ipAddress" TEXT,
    "appVersion" TEXT,
    "registeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "pairedAt" TIMESTAMP(3),
    "consecutiveMissedHeartbeats" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Device_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Device_pairingToken_key" UNIQUE ("pairingToken")
);

CREATE INDEX IF NOT EXISTS "Device_tenantId_idx" ON "Device"("tenantId");
CREATE INDEX IF NOT EXISTS "Device_isActive_status_idx" ON "Device"("isActive", "status");

CREATE TABLE IF NOT EXISTS "MerchantApiKey" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "label" TEXT NOT NULL,
    "keyPrefix" TEXT NOT NULL,
    "keyHash" TEXT NOT NULL,
    "keyPreview" TEXT NOT NULL,
    "allowedIps" TEXT,
    "webhookUrl" TEXT,
    "webhookSecret" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),
    "lastUsedAt" TIMESTAMP(3),
    "totalRequests" INTEGER NOT NULL DEFAULT 0,
    "rateLimitPerMinute" INTEGER NOT NULL DEFAULT 60,

    CONSTRAINT "MerchantApiKey_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "MerchantApiKey_keyHash_key" UNIQUE ("keyHash")
);

CREATE INDEX IF NOT EXISTS "MerchantApiKey_tenantId_idx" ON "MerchantApiKey"("tenantId");
CREATE INDEX IF NOT EXISTS "MerchantApiKey_isActive_createdAt_idx" ON "MerchantApiKey"("isActive", "createdAt");

CREATE TABLE IF NOT EXISTS "Transaction" (
    "id" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "transactionType" TEXT NOT NULL,
    "captureMethod" TEXT NOT NULL,
    "senderNumber" TEXT NOT NULL,
    "grossAmount" DECIMAL(12,2) NOT NULL,
    "cashoutCharge" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "netAmount" DECIMAL(12,2) NOT NULL,
    "transactionId" TEXT NOT NULL,
    "rawSmsBody" TEXT,
    "rawNotificationBody" TEXT,
    "parsedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "deviceId" TEXT,
    "merchantApiKeyId" TEXT,
    "tenantId" TEXT,
    "webhookDelivered" BOOLEAN NOT NULL DEFAULT false,
    "webhookAttempts" INTEGER NOT NULL DEFAULT 0,
    "webhookLastAttemptAt" TIMESTAMP(3),
    "webhookResponseCode" INTEGER,
    "logs" TEXT NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Transaction_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Transaction_transactionId_key" UNIQUE ("transactionId")
);

CREATE INDEX IF NOT EXISTS "Transaction_platform_status_createdAt_idx" ON "Transaction"("platform", "status", "createdAt");
CREATE INDEX IF NOT EXISTS "Transaction_senderNumber_idx" ON "Transaction"("senderNumber");
CREATE INDEX IF NOT EXISTS "Transaction_merchantApiKeyId_createdAt_idx" ON "Transaction"("merchantApiKeyId", "createdAt");
CREATE INDEX IF NOT EXISTS "Transaction_tenantId_createdAt_idx" ON "Transaction"("tenantId", "createdAt");
CREATE INDEX IF NOT EXISTS "Transaction_status_createdAt_idx" ON "Transaction"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "Transaction_transactionType_platform_idx" ON "Transaction"("transactionType", "platform");

CREATE TABLE IF NOT EXISTS "ApkRelease" (
    "id" TEXT NOT NULL,
    "versionName" TEXT NOT NULL,
    "versionCode" INTEGER NOT NULL,
    "easBuildId" TEXT NOT NULL,
    "downloadUrl" TEXT NOT NULL,
    "fileSizeBytes" INTEGER,
    "sha256Checksum" TEXT NOT NULL,
    "releaseNotes" TEXT,
    "isCurrent" BOOLEAN NOT NULL DEFAULT true,
    "builtAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApkRelease_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ApkRelease_isCurrent_idx" ON "ApkRelease"("isCurrent");

CREATE TABLE IF NOT EXISTS "PaymentIntent" (
    "id" TEXT NOT NULL,
    "merchantRef" TEXT,
    "platform" TEXT NOT NULL,
    "grossAmount" DECIMAL(12,2) NOT NULL,
    "cashoutCharge" DECIMAL(12,2) NOT NULL,
    "netAmount" DECIMAL(12,2) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "instructions" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "merchantApiKeyId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentIntent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "PaymentIntent_status_createdAt_idx" ON "PaymentIntent"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "PaymentIntent_platform_status_idx" ON "PaymentIntent"("platform", "status");

CREATE TABLE IF NOT EXISTS "AuditEvent" (
    "id" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'info',
    "message" TEXT NOT NULL,
    "detail" TEXT,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "actorId" TEXT,
    "targetId" TEXT,
    "targetType" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "AuditEvent_category_createdAt_idx" ON "AuditEvent"("category", "createdAt");
CREATE INDEX IF NOT EXISTS "AuditEvent_severity_createdAt_idx" ON "AuditEvent"("severity", "createdAt");
CREATE INDEX IF NOT EXISTS "AuditEvent_actorId_createdAt_idx" ON "AuditEvent"("actorId", "createdAt");
CREATE INDEX IF NOT EXISTS "AuditEvent_targetType_targetId_createdAt_idx" ON "AuditEvent"("targetType", "targetId", "createdAt");

CREATE TABLE IF NOT EXISTS "Report" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "frequency" TEXT NOT NULL DEFAULT 'once',
    "filters" TEXT,
    "fileUrl" TEXT,
    "fileSizeBytes" INTEGER,
    "rowCount" INTEGER,
    "generatedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "scheduledFor" TIMESTAMP(3),
    "sentToTelegram" BOOLEAN NOT NULL DEFAULT false,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Report_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "Report_status_createdAt_idx" ON "Report"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "Report_type_frequency_idx" ON "Report"("type", "frequency");

CREATE TABLE IF NOT EXISTS "Tenant" (
    "id" TEXT NOT NULL,
    "businessName" TEXT NOT NULL,
    "businessSlug" TEXT NOT NULL,
    "industry" TEXT,
    "websiteUrl" TEXT,
    "logoUrl" TEXT,
    "contactEmail" TEXT NOT NULL,
    "contactPhone" TEXT NOT NULL,
    "telegramBotToken" TEXT NOT NULL,
    "telegramChatId" TEXT NOT NULL,
    "telegramVerified" BOOLEAN NOT NULL DEFAULT false,
    "subscriptionTier" TEXT NOT NULL DEFAULT 'FREE',
    "subscriptionStartedAt" TIMESTAMP(3),
    "subscriptionExpiresAt" TIMESTAMP(3),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isSuspended" BOOLEAN NOT NULL DEFAULT false,
    "suspensionReason" TEXT,
    "suspendedAt" TIMESTAMP(3),
    "suspendedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Tenant_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Tenant_businessSlug_key" UNIQUE ("businessSlug"),
    CONSTRAINT "Tenant_contactEmail_key" UNIQUE ("contactEmail")
);

CREATE INDEX IF NOT EXISTS "Tenant_businessSlug_idx" ON "Tenant"("businessSlug");
CREATE INDEX IF NOT EXISTS "Tenant_isActive_idx" ON "Tenant"("isActive");
CREATE INDEX IF NOT EXISTS "Tenant_subscriptionTier_idx" ON "Tenant"("subscriptionTier");

CREATE TABLE IF NOT EXISTS "TenantAdmin" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "hashedPassword" TEXT NOT NULL,
    "failedLoginCount" INTEGER NOT NULL DEFAULT 0,
    "isLocked" BOOLEAN NOT NULL DEFAULT false,
    "lockedAt" TIMESTAMP(3),
    "lastLoginAt" TIMESTAMP(3),
    "lastLoginIp" TEXT,
    "passwordResetToken" TEXT,
    "passwordResetExpiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TenantAdmin_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "TenantAdmin_email_key" UNIQUE ("email")
);

CREATE INDEX IF NOT EXISTS "TenantAdmin_tenantId_idx" ON "TenantAdmin"("tenantId");
CREATE INDEX IF NOT EXISTS "TenantAdmin_email_idx" ON "TenantAdmin"("email");

CREATE TABLE IF NOT EXISTS "SupremeAdmin" (
    "id" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "hashedPassword" TEXT NOT NULL,
    "telegramId" TEXT NOT NULL,
    "permissionLevel" INTEGER NOT NULL DEFAULT 1,
    "lastLoginAt" TIMESTAMP(3),
    "lastLoginIp" TEXT,
    "failedLoginCount" INTEGER NOT NULL DEFAULT 0,
    "isLocked" BOOLEAN NOT NULL DEFAULT false,
    "lockedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SupremeAdmin_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "SupremeAdmin_username_key" UNIQUE ("username")
);

CREATE TABLE IF NOT EXISTS "SystemAccessLog" (
    "id" TEXT NOT NULL,
    "actorType" TEXT NOT NULL,
    "actorId" TEXT,
    "actorLabel" TEXT,
    "action" TEXT NOT NULL,
    "actionCategory" TEXT NOT NULL,
    "description" TEXT,
    "targetTenantId" TEXT,
    "targetResourceType" TEXT,
    "targetResourceId" TEXT,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "requestPath" TEXT,
    "success" BOOLEAN NOT NULL DEFAULT true,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SystemAccessLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "SystemAccessLog_actorType_actorId_createdAt_idx" ON "SystemAccessLog"("actorType", "actorId", "createdAt");
CREATE INDEX IF NOT EXISTS "SystemAccessLog_actionCategory_createdAt_idx" ON "SystemAccessLog"("actionCategory", "createdAt");
CREATE INDEX IF NOT EXISTS "SystemAccessLog_targetTenantId_createdAt_idx" ON "SystemAccessLog"("targetTenantId", "createdAt");

CREATE TABLE IF NOT EXISTS "SupremeTwoFaSession" (
    "id" TEXT NOT NULL,
    "supremeAdminId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "isConsumed" BOOLEAN NOT NULL DEFAULT false,
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "ipAddress" TEXT,
    "userAgent" TEXT,

    CONSTRAINT "SupremeTwoFaSession_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "SupremeTwoFaSession_supremeAdminId_idx" ON "SupremeTwoFaSession"("supremeAdminId");

-- =============================================================================
-- Foreign Key Constraints (added after all tables exist to avoid ordering issues)
-- =============================================================================

ALTER TABLE "TwoFaSession"
    ADD CONSTRAINT "TwoFaSession_adminId_fkey"
    FOREIGN KEY ("adminId") REFERENCES "AdminProfile"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Device"
    ADD CONSTRAINT "Device_tenantId_fkey"
    FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "MerchantApiKey"
    ADD CONSTRAINT "MerchantApiKey_tenantId_fkey"
    FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Transaction"
    ADD CONSTRAINT "Transaction_deviceId_fkey"
    FOREIGN KEY ("deviceId") REFERENCES "Device"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Transaction"
    ADD CONSTRAINT "Transaction_merchantApiKeyId_fkey"
    FOREIGN KEY ("merchantApiKeyId") REFERENCES "MerchantApiKey"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Transaction"
    ADD CONSTRAINT "Transaction_tenantId_fkey"
    FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PaymentIntent"
    ADD CONSTRAINT "PaymentIntent_merchantApiKeyId_fkey"
    FOREIGN KEY ("merchantApiKeyId") REFERENCES "MerchantApiKey"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "TenantAdmin"
    ADD CONSTRAINT "TenantAdmin_tenantId_fkey"
    FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
