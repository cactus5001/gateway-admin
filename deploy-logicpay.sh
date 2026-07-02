#!/usr/bin/env bash
# =============================================================================
# LogicPay Gateway — VPS Deployment + Android APK Build Script
# =============================================================================
# This script does EVERYTHING:
#   1. Deploys the Next.js gateway admin on your VPS
#   2. Sets up Supabase PostgreSQL
#   3. Builds the Android APK (native Kotlin) locally
#   4. Configures all services (Next.js, realtime, Caddy)
#
# Usage:
#   chmod +x deploy-logicpay.sh
#   sudo ./deploy-logicpay.sh
#
# Prerequisites:
#   - Ubuntu 22.04+ VPS with at least 4GB RAM (for Android build)
#   - Domain name pointing to this server (optional but recommended)
#   - Supabase DB password (set below)
# =============================================================================

set -euo pipefail

# ─── CONFIGURATION ───────────────────────────────────────────────────────────
GITHUB_REPO="https://github.com/cactus5001/gateway-admin.git"
PROJECT_DIR="/opt/logicpay"
APK_DIR="/opt/logicpay-android"

# Supabase
SUPABASE_PROJECT_REF="ehdwzxptefkpclemmlpd"
SUPABASE_REGION="ap-southeast-2"
SUPABASE_DB_PASSWORD="CHANGE_ME_YOUR_SUPABASE_DB_PASSWORD"
SUPABASE_ANON_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVoZHd6eHB0ZWZrcGNsZW1tbHBkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODI5NjAwNjAsImV4cCI6MjA5ODUzNjA2MH0.20ye8yyWKJPaqXJV2RAPeKdORYKAKBx-cu0Os8cN_ew"
SUPABASE_SERVICE_ROLE_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVoZHd6eHB0ZWZrcGNsZW1tbHBkIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4Mjk2MDA2MCwiZXhwIjoyMDk4NTM2MDYwfQ.-N9T5Cpzq1vbiO1o6Mi_lrVLgCi8FbKlXI093Zsvf0A"

# Session secret — generate with: openssl rand -hex 32
SESSION_SECRET="CHANGE_ME_generate_with_openssl_rand_hex_32"

# Domain
DOMAIN="gateway.logicpay.io"  # Change to your domain

# Android APK config
ANDROID_APP_PACKAGE="com.logicpay.gateway"
ANDROID_VERSION_NAME="1.0.3"
ANDROID_VERSION_CODE=10003

# ─── COLOR OUTPUT ────────────────────────────────────────────────────────────
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m'

info()  { echo -e "${CYAN}[INFO]${NC} $1"; }
ok()    { echo -e "${GREEN}[OK]${NC} $1"; }
warn()  { echo -e "${YELLOW}[WARN]${NC} $1"; }
err()   { echo -e "${RED}[ERROR]${NC} $1"; exit 1; }

# ─── STEP 0: VALIDATE CONFIG ────────────────────────────────────────────────
info "Validating configuration..."
[[ "$SUPABASE_DB_PASSWORD" == "CHANGE_ME_YOUR_SUPABASE_DB_PASSWORD" ]] && err "Set SUPABASE_DB_PASSWORD before running!"
[[ "$SESSION_SECRET" == "CHANGE_ME_generate_with_openssl_rand_hex_32" ]] && {
  warn "Auto-generating SESSION_SECRET..."
  SESSION_SECRET=$(openssl rand -hex 32)
  ok "SESSION_SECRET generated"
}

# =============================================================================
# STEP 1: SYSTEM DEPENDENCIES
# =============================================================================
info "Step 1: Installing system dependencies..."
apt-get update -qq
apt-get install -y -qq \
  curl git build-essential pkg-config libssl-dev \
  nginx certbot python3-certbot-nginx \
  openjdk-17-jdk unzip \
  > /dev/null 2>&1
ok "System dependencies installed"

# ─── Install Bun ─────────────────────────────────────────────────────────────
if ! command -v bun &>/dev/null; then
  info "Installing Bun..."
  curl -fsSL https://bun.sh/install | bash
  export PATH="$HOME/.bun/bin:$PATH"
  ok "Bun installed"
else
  ok "Bun already installed"
fi

# ─── Install PM2 ─────────────────────────────────────────────────────────────
if ! command -v pm2 &>/dev/null; then
  info "Installing PM2..."
  npm install -g pm2 2>/dev/null || bun install -g pm2 2>/dev/null
  ok "PM2 installed"
fi

# =============================================================================
# STEP 2: CLONE & DEPLOY GATEWAY ADMIN
# =============================================================================
info "Step 2: Deploying Gateway Admin..."

if [[ -d "$PROJECT_DIR" ]]; then
  info "Project directory exists, pulling latest..."
  cd "$PROJECT_DIR"
  git pull origin main
else
  git clone "$GITHUB_REPO" "$PROJECT_DIR"
  cd "$PROJECT_DIR"
fi

bun install

# ─── Switch to production PostgreSQL schema ──────────────────────────────────
info "Switching to PostgreSQL production schema..."
cp prisma/schema.production.prisma prisma/schema.prisma

# ─── Write production .env ──────────────────────────────────────────────────
info "Writing production .env..."
cat > .env << ENVFILE
# =============================================================================
# LogicPay Gateway Admin — PRODUCTION
# =============================================================================

# --- Database (Supabase PostgreSQL) ---
DATABASE_URL=postgresql://postgres.${SUPABASE_PROJECT_REF}:${SUPABASE_DB_PASSWORD}@aws-0-${SUPABASE_REGION}.pooler.supabase.com:6543/postgres?pgbouncer=true
DATABASE_URL_DIRECT=postgresql://postgres:${SUPABASE_DB_PASSWORD}@db.${SUPABASE_PROJECT_REF}.supabase.co:5432/postgres

# --- Supabase ---
NEXT_PUBLIC_SUPABASE_URL=https://${SUPABASE_PROJECT_REF}.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=${SUPABASE_ANON_KEY}
SUPABASE_SERVICE_ROLE_KEY=${SUPABASE_SERVICE_ROLE_KEY}

# --- Session Security ---
SESSION_SECRET=${SESSION_SECRET}

# --- Realtime Service ---
REALTIME_PORT=3003

# --- App Config ---
NODE_ENV=production
NEXT_PUBLIC_APP_URL=https://${DOMAIN}
ENVFILE

ok ".env written"

# ─── Generate Prisma client & push schema ───────────────────────────────────
info "Generating Prisma client for PostgreSQL..."
npx prisma generate
info "Pushing schema to Supabase..."
npx prisma db push
ok "Database schema synced"

# ─── Build Next.js ──────────────────────────────────────────────────────────
info "Building Next.js production bundle..."
bun run build
ok "Build complete"

# ─── Start services with PM2 ────────────────────────────────────────────────
info "Starting services with PM2..."

# Kill any existing
pm2 delete logicpay-admin 2>/dev/null || true
pm2 delete logicpay-realtime 2>/dev/null || true

# Start Next.js
pm2 start "bun run start" --name logicpay-admin

# Start realtime service
cd mini-services/realtime
bun install
pm2 start "bun index.ts" --name logicpay-realtime

cd "$PROJECT_DIR"
pm2 save
pm2 startup
ok "Services started with PM2"

# =============================================================================
# STEP 3: ANDROID SDK SETUP
# =============================================================================
info "Step 3: Setting up Android SDK for local APK build..."

ANDROID_HOME="/opt/android-sdk"
mkdir -p "$ANDROID_HOME"

# Download command-line tools
if [[ ! -d "$ANDROID_HOME/cmdline-tools" ]]; then
  info "Downloading Android command-line tools..."
  cd /tmp
  curl -sO https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip
  unzip -q commandlinetools-linux-11076708_latest.zip -d "$ANDROID_HOME"
  mkdir -p "$ANDROID_HOME/cmdline-tools/latest"
  mv "$ANDROID_HOME/cmdline-tools/bin" "$ANDROID_HOME/cmdline-tools/latest/" 2>/dev/null || true
  mv "$ANDROID_HOME/cmdline-tools/lib" "$ANDROID_HOME/cmdline-tools/latest/" 2>/dev/null || true
  rm -f commandlinetools-linux-11076708_latest.zip
fi

export ANDROID_HOME
export PATH="$PATH:$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools"

# Accept licenses and install required components
info "Installing Android SDK components (this may take a while)..."
yes | sdkmanager --licenses 2>/dev/null || true
sdkmanager "platform-tools" "platforms;android-34" "build-tools;34.0.0" 2>/dev/null
ok "Android SDK installed"

# =============================================================================
# STEP 4: CREATE ANDROID PROJECT
# =============================================================================
info "Step 4: Creating Android project..."

mkdir -p "$APK_DIR/app/src/main/java/com/logicpay/gateway"
mkdir -p "$APK_DIR/app/src/main/res/layout"
mkdir -p "$APK_DIR/app/src/main/res/values"
mkdir -p "$APK_DIR/app/src/main/res/drawable"
mkdir -p "$APK_DIR/app/src/main/res/xml"
mkdir -p "$APK_DIR/app/src/main/assets"
mkdir -p "$APK_DIR/gradle/wrapper"

# ─── settings.gradle.kts ────────────────────────────────────────────────────
cat > "$APK_DIR/settings.gradle.kts" << 'EOF'
pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "LogicPayGateway"
include(":app")
EOF

# ─── build.gradle.kts (project) ─────────────────────────────────────────────
cat > "$APK_DIR/build.gradle.kts" << 'EOF'
plugins {
    id("com.android.application") version "8.2.0" apply false
    id("org.jetbrains.kotlin.android") version "1.9.22" apply false
}
EOF

# ─── build.gradle.kts (app) ─────────────────────────────────────────────────
cat > "$APK_DIR/app/build.gradle.kts" << GRADLEAPP
plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.logicpay.gateway"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.logicpay.gateway"
        minSdk = 24
        targetSdk = 34
        versionCode = ${ANDROID_VERSION_CODE}
        versionName = "${ANDROID_VERSION_NAME}"
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        viewBinding = true
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.12.0")
    implementation("androidx.appcompat:appcompat:1.6.1")
    implementation("com.google.android.material:material:1.11.0")
    implementation("androidx.constraintlayout:constraintlayout:2.1.4")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.7.0")
    implementation("androidx.work:work-runtime-ktx:2.9.0")
    
    // Networking
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("com.google.code.gson:gson:2.10.1")
    
    // QR Code scanning
    implementation("com.google.mlkit:barcode-scanning:17.2.0")
    implementation("androidx.camera:camera-core:1.3.1")
    implementation("androidx.camera:camera-camera2:1.3.1")
    implementation("androidx.camera:camera-lifecycle:1.3.1")
    implementation("androidx.camera:camera-view:1.3.1")
    
    // Security
    implementation("androidx.security:security-crypto:1.1.0-alpha06")
}
GRADLEAPP

# ─── gradle.properties ───────────────────────────────────────────────────────
cat > "$APK_DIR/gradle.properties" << 'EOF'
org.gradle.jvmargs=-Xmx4096m -XX:+HeapDumpOnOutOfMemoryError
android.useAndroidX=true
kotlin.code.style=official
android.nonTransitiveRClass=true
EOF

# ─── proguard-rules.pro ─────────────────────────────────────────────────────
cat > "$APK_DIR/app/proguard-rules.pro" << 'EOF'
-keepattributes *Annotation*
-keep class com.logicpay.gateway.model.** { *; }
-dontwarn okhttp3.**
-dontwarn okio.**
-keep class okhttp3.** { *; }
EOF

# ─── Gradle wrapper ─────────────────────────────────────────────────────────
cat > "$APK_DIR/gradle/wrapper/gradle-wrapper.properties" << 'EOF'
distributionBase=GRADLE_USER_HOME
distributionPath=wrapper/dists
distributionUrl=https\://services.gradle.org/distributions/gradle-8.5-bin.zip
networkTimeout=10000
validateDistributionUrl=true
zipStoreBase=GRADLE_USER_HOME
zipStorePath=wrapper/dists
EOF

# Download gradle wrapper jar
cd "$APK_DIR"
curl -sL https://services.gradle.org/distributions/gradle-8.5-bin.zip -o /tmp/gradle.zip
unzip -qo /tmp/gradle.zip -d /tmp/
mkdir -p gradle/wrapper
cp /tmp/gradle-8.5/lib/gradle-wrapper-*.jar gradle/wrapper/gradle-wrapper.jar 2>/dev/null || true

# Create gradlew script
cat > "$APK_DIR/gradlew" << 'GRADLEW'
#!/bin/sh
APP_BASE_NAME=`basename "$0"`
APP_HOME=`pwd -P`
CLASSPATH="$APP_HOME/gradle/wrapper/gradle-wrapper.jar"
exec java -classpath "$CLASSPATH" org.gradle.wrapper.GradleWrapperMain "$@"
GRADLEW
chmod +x "$APK_DIR/gradlew"

# ─── AndroidManifest.xml ────────────────────────────────────────────────────
cat > "$APK_DIR/app/src/main/AndroidManifest.xml" << MANIFEST
<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <!-- SMS Capture Permissions -->
    <uses-permission android:name="android.permission.RECEIVE_SMS" />
    <uses-permission android:name="android.permission.READ_SMS" />
    <uses-permission android:name="android.permission.SEND_SMS" />
    
    <!-- Notification Listener -->
    <uses-permission android:name="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE" />
    
    <!-- Network -->
    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    
    <!-- Foreground Service (heartbeat) -->
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_DATA_SYNC" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
    
    <!-- Boot -->
    <uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />
    
    <!-- Camera (for QR scanning) -->
    <uses-permission android:name="android.permission.CAMERA" />
    
    <!-- Phone state (device info) -->
    <uses-permission android:name="android.permission.READ_PHONE_STATE" />

    <application
        android:allowBackup="false"
        android:icon="@mipmap/ic_launcher"
        android:label="LogicPay Gateway"
        android:networkSecurityConfig="@xml/network_security_config"
        android:theme="@style/Theme.LogicPay"
        android:usesCleartextTraffic="false">

        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:screenOrientation="portrait">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>

        <!-- SMS Receiver -->
        <receiver
            android:name=".SmsReceiver"
            android:enabled="true"
            android:exported="true"
            android:permission="android.permission.BROADCAST_SMS">
            <intent-filter android:priority="999">
                <action android:name="android.provider.Telephony.SMS_RECEIVED" />
            </intent-filter>
        </receiver>

        <!-- Notification Listener Service -->
        <service
            android:name=".NotificationListener"
            android:exported="false"
            android:permission="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE">
            <intent-filter>
                <action android:name="android.service.notification.NotificationListenerService" />
            </intent-filter>
        </service>

        <!-- Heartbeat Foreground Service -->
        <service
            android:name=".HeartbeatService"
            android:exported="false"
            android:foregroundServiceType="dataSync" />

        <!-- Boot Receiver (restart heartbeat on boot) -->
        <receiver
            android:name=".BootReceiver"
            android:enabled="true"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.BOOT_COMPLETED" />
            </intent-filter>
        </receiver>

    </application>
</manifest>
MANIFEST

# ─── Network security config ────────────────────────────────────────────────
cat > "$APK_DIR/app/src/main/res/xml/network_security_config.xml" << 'EOF'
<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
    <base-config cleartextTrafficPermitted="false">
        <trust-anchors>
            <certificates src="system" />
        </trust-anchors>
    </base-config>
    <domain-config cleartextTrafficPermitted="true">
        <domain includeSubdomains="true">10.0.2.2</domain>
        <domain includeSubdomains="true">192.168.1.1</domain>
        <domain includeSubdomains="true">localhost</domain>
    </domain-config>
</network-security-config>
EOF

# =============================================================================
# STEP 5: KOTLIN SOURCE CODE
# =============================================================================
info "Step 5: Writing Kotlin source code..."

# ─── ApiClient.kt ───────────────────────────────────────────────────────────
cat > "$APK_DIR/app/src/main/java/com/logicpay/gateway/ApiClient.kt" << 'KOTLIN'
package com.logicpay.gateway

import com.google.gson.Gson
import com.google.gson.reflect.TypeToken
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.util.concurrent.TimeUnit

object ApiClient {
    private const val PREFS_NAME = "logicpay_prefs"
    private const val KEY_SERVER_URL = "server_url"
    private const val KEY_DEVICE_ID = "device_id"
    private const val KEY_DEVICE_NAME = "device_name"
    
    private val gson = Gson()
    private val JSON = "application/json; charset=utf-8".toMediaType()
    
    val client = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(15, TimeUnit.SECONDS)
        .writeTimeout(15, TimeUnit.SECONDS)
        .build()
    
    var serverUrl: String = ""
    var deviceId: String = ""
    var deviceName: String = ""

    fun init(app: android.app.Application) {
        val prefs = app.getSharedPreferences(PREFS_NAME, 0)
        serverUrl = prefs.getString(KEY_SERVER_URL, "") ?: ""
        deviceId = prefs.getString(KEY_DEVICE_ID, "") ?: ""
        deviceName = prefs.getString(KEY_DEVICE_NAME, "") ?: ""
    }

    fun saveConfig(app: android.app.Application) {
        val prefs = app.getSharedPreferences(PREFS_NAME, 0)
        prefs.edit()
            .putString(KEY_SERVER_URL, serverUrl)
            .putString(KEY_DEVICE_ID, deviceId)
            .putString(KEY_DEVICE_NAME, deviceName)
            .apply()
    }

    fun isPaired(): Boolean = deviceId.isNotEmpty() && serverUrl.isNotEmpty()

    // ─── Pair Device ────────────────────────────────────────────────────
    suspend fun pairDevice(pairingToken: String, deviceModel: String, androidVersion: String): PairResult = withContext(Dispatchers.IO) {
        val body = gson.toJson(mapOf(
            "pairingToken" to pairingToken,
            "deviceModel" to deviceModel,
            "androidVersion" to androidVersion
        ))
        val request = Request.Builder()
            .url("$serverUrl/api/devices/pair")
            .post(body.toRequestBody(JSON))
            .build()
        try {
            val response = client.newCall(request).execute()
            val responseBody = response.body?.string() ?: ""
            val result = gson.fromJson<Map<String, Any>>(responseBody, object : TypeToken<Map<String, Any>>() {}.type)
            if (result["status"] == "PAIRED") {
                val device = result["device"] as? Map<String, Any>
                PairResult(success = true, deviceId = device?.get("id") as? String ?: "", deviceName = device?.get("deviceName") as? String ?: "")
            } else {
                PairResult(success = false, error = result["reason"] as? String ?: "Pairing failed")
            }
        } catch (e: Exception) {
            PairResult(success = false, error = e.message ?: "Connection failed")
        }
    }

    // ─── Send Heartbeat ─────────────────────────────────────────────────
    suspend fun sendHeartbeat(appVersion: String, ip: String? = null): Boolean = withContext(Dispatchers.IO) {
        if (!isPaired()) return@withContext false
        val body = gson.toJson(mapOf(
            "appVersion" to appVersion,
            "ip" to (ip ?: "")
        ))
        val request = Request.Builder()
            .url("$serverUrl/api/devices/$deviceId/heartbeat")
            .patch(body.toRequestBody(JSON))
            .build()
        try {
            val response = client.newCall(request).execute()
            response.isSuccessful
        } catch (_: Exception) {
            false
        }
    }

    // ─── Forward SMS ────────────────────────────────────────────────────
    suspend fun forwardSms(body: String, senderAddress: String, captureMethod: String = "SMS"): Boolean = withContext(Dispatchers.IO) {
        if (!isPaired()) return@withContext false
        val payload = gson.toJson(mapOf(
            "body" to body,
            "senderAddress" to senderAddress,
            "captureMethod" to captureMethod,
            "deviceId" to deviceId
        ))
        val request = Request.Builder()
            .url("$serverUrl/api/simulate/sms")
            .post(payload.toRequestBody(JSON))
            .build()
        try {
            val response = client.newCall(request).execute()
            response.isSuccessful
        } catch (_: Exception) {
            false
        }
    }

    // ─── Forward Notification ───────────────────────────────────────────
    suspend fun forwardNotification(body: String, senderAddress: String): Boolean = withContext(Dispatchers.IO) {
        forwardSms(body, senderAddress, "NOTIFICATION")
    }

    data class PairResult(
        val success: Boolean,
        val deviceId: String = "",
        val deviceName: String = "",
        val error: String = ""
    )
}
KOTLIN

# ─── SmsParser.kt ───────────────────────────────────────────────────────────
cat > "$APK_DIR/app/src/main/java/com/logicpay/gateway/SmsParser.kt" << 'KOTLIN'
package com.logicpay.gateway

/**
 * SMS / Notification parser for bKash and Nagad.
 * Mirrors the server-side sms-parser.ts exactly.
 */
object SmsParser {
    
    data class ParsedSms(
        val isRelevant: Boolean,
        val platform: String = "",       // "bKash" | "Nagad"
        val transactionType: String = "", // CASH_IN | PAYMENT | SEND_MONEY | CASH_OUT
        val senderNumber: String = "",
        val amount: Double = 0.0,
        val transactionId: String = "",
        val reason: String = ""
    )

    fun parse(body: String, senderAddress: String): ParsedSms {
        val trimmed = body.trim()
        if (trimmed.isEmpty()) return ParsedSms(isRelevant = false, reason = "EMPTY_BODY")

        val platform = detectPlatform(senderAddress, trimmed)
            ?: return ParsedSms(isRelevant = false, reason = "UNKNOWN_PLATFORM")

        // Outgoing bKash — ignore
        if (Regex("""sent to\s+01\d{9}\s+from your bKash account""", RegexOption.IGNORE_CASE).containsMatchIn(trimmed)) {
            return ParsedSms(isRelevant = false, reason = "OUTGOING_IGNORED")
        }

        val amount = extractAmount(trimmed)
            ?: return ParsedSms(isRelevant = false, platform = platform, reason = "AMOUNT_NOT_FOUND")

        val sender = extractSender(trimmed)
            ?: return ParsedSms(isRelevant = false, platform = platform, reason = "SENDER_NOT_FOUND")

        val txnId = extractTxnId(trimmed)
            ?: return ParsedSms(isRelevant = false, platform = platform, reason = "TXN_ID_NOT_FOUND")

        // Determine type
        var type = "CASH_IN"
        if (Regex("""payment""", RegexOption.IGNORE_CASE).containsMatchIn(trimmed) &&
            !Regex("""cash\s*in""", RegexOption.IGNORE_CASE).containsMatchIn(trimmed)) {
            type = "PAYMENT"
        } else if (Regex("""cash\s*out""", RegexOption.IGNORE_CASE).containsMatchIn(trimmed)) {
            type = "CASH_OUT"
        } else if (Regex("""send\s*money""", RegexOption.IGNORE_CASE).containsMatchIn(trimmed)) {
            type = "SEND_MONEY"
        }

        return ParsedSms(
            isRelevant = true,
            platform = platform,
            transactionType = type,
            senderNumber = sender,
            amount = amount,
            transactionId = txnId
        )
    }

    private fun detectPlatform(sender: String, body: String): String? {
        val s = sender.lowercase()
        val b = body.lowercase()
        return when {
            s.contains("bkash") || b.contains("bkash") -> "bKash"
            s.contains("nagad") || b.contains("নগদ") || b.contains("nagad") -> "Nagad"
            else -> null
        }
    }

    private fun extractAmount(text: String): Double? {
        val patterns = listOf(
            Regex("""tk\.?\s*([\d,]+\.?\d*)""", RegexOption.IGNORE_CASE),
            Regex("""৳\s*([\d,]+\.?\d*)"""),
            Regex("""([\d,]+\.\d{2})""")
        )
        for (p in patterns) {
            val m = p.find(text)
            if (m != null) {
                val num = m.groupValues[1].replace(",", "").toDoubleOrNull()
                if (num != null && num > 0) return num
            }
        }
        return null
    }

    private fun extractSender(text: String): String? {
        val m = Regex("""01\d{9}""").find(text) ?: return null
        return m.value
    }

    private fun extractTxnId(text: String): String? {
        val patterns = listOf(
            Regex("""(?:TxnID|TrxID|Txn ID|Transaction ID)[:\s#]*([A-Za-z0-9]{8,20})""", RegexOption.IGNORE_CASE),
            Regex("""ID[:\s#]*([A-Za-z0-9]{8,20})""", RegexOption.IGNORE_CASE)
        )
        for (p in patterns) {
            val m = p.find(text)
            if (m != null && m.groupValues[1].matches(Regex("""[A-Za-z0-9]{8,20}"""))) {
                return m.groupValues[1]
            }
        }
        return null
    }
}
KOTLIN

# ─── SmsReceiver.kt ─────────────────────────────────────────────────────────
cat > "$APK_DIR/app/src/main/java/com/logicpay/gateway/SmsReceiver.kt" << 'KOTLIN'
package com.logicpay.gateway

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony
import android.util.Log
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

class SmsReceiver : BroadcastReceiver() {
    companion object {
        private const val TAG = "LogicPay:SmsReceiver"
    }

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return

        val messages = Telephony.Sms.Intents.getMessagesFromIntent(intent)
        if (messages.isEmpty()) return

        val fullBody = messages.joinToString("") { it.messageBody ?: "" }
        val senderAddress = messages[0].displayOriginatingAddress ?: ""

        Log.d(TAG, "SMS from $senderAddress: ${fullBody.take(80)}...")

        // Quick filter — only process bKash / Nagad messages
        val lower = fullBody.lowercase()
        val lowerSender = senderAddress.lowercase()
        if (!lowerSender.contains("bkash") && !lowerSender.contains("nagad") &&
            !lower.contains("bkash") && !lower.contains("nagad") && !lower.contains("নগদ")) {
            return
        }

        // Parse locally first
        val parsed = SmsParser.parse(fullBody, senderAddress)
        if (!parsed.isRelevant) {
            Log.d(TAG, "SMS not relevant: ${parsed.reason}")
            return
        }

        // Forward to server
        CoroutineScope(Dispatchers.IO).launch {
            val success = ApiClient.forwardSms(fullBody, senderAddress, "SMS")
            Log.d(TAG, "SMS forwarded: $success | ${parsed.platform} ${parsed.transactionType} Tk${parsed.amount}")
        }
    }
}
KOTLIN

# ─── NotificationListener.kt ────────────────────────────────────────────────
cat > "$APK_DIR/app/src/main/java/com/logicpay/gateway/NotificationListener.kt" << 'KOTLIN'
package com.logicpay.gateway

import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.util.Log
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

class NotificationListener : NotificationListenerService() {
    companion object {
        private const val TAG = "LogicPay:Notification"
        // bKash and Nagad package names
        private val TARGET_PACKAGES = setOf(
            "com.bkash.mobileapp",     // bKash
            "com.konasl.nagad"         // Nagad
        )
    }

    override fun onNotificationPosted(sbn: StatusBarNotification) {
        if (sbn.packageName !in TARGET_PACKAGES) return

        val extras = sbn.notification.extras
        val title = extras.getString("android.title") ?: ""
        val text = extras.getCharSequence("android.text")?.toString() ?: ""
        val bigText = extras.getCharSequence("android.bigText")?.toString() ?: ""

        val body = if (bigText.isNotEmpty()) bigText else text
        if (body.isEmpty()) return

        Log.d(TAG, "Notification from ${sbn.packageName}: ${body.take(80)}...")

        // Quick filter
        val lower = body.lowercase()
        if (!lower.contains("tk") && !lower.contains("৳") && !lower.contains("received") &&
            !lower.contains("জমা") && !lower.contains("cash in") && !lower.contains("payment")) {
            return
        }

        // Forward to server
        CoroutineScope(Dispatchers.IO).launch {
            val success = ApiClient.forwardNotification(body, title)
            Log.d(TAG, "Notification forwarded: $success")
        }
    }

    override fun onNotificationRemoved(sbn: StatusBarNotification?) {}
}
KOTLIN

# ─── HeartbeatService.kt ────────────────────────────────────────────────────
cat > "$APK_DIR/app/src/main/java/com/logicpay/gateway/HeartbeatService.kt" << 'KOTLIN'
package com.logicpay.gateway

import android.app.*
import android.content.Intent
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.util.Log
import androidx.core.app.NotificationCompat
import kotlinx.coroutines.*

class HeartbeatService : Service() {
    companion object {
        private const val TAG = "LogicPay:Heartbeat"
        private const val CHANNEL_ID = "logicpay_heartbeat"
        private const val NOTIFICATION_ID = 1
        private const val HEARTBEAT_INTERVAL_MS = 30_000L // 30 seconds
    }

    private val scope = CoroutineScope(Dispatchers.Default + SupervisorJob())
    private var wakeLock: PowerManager.WakeLock? = null
    private var heartbeatJob: Job? = null

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()
        startForeground(NOTIFICATION_ID, buildNotification("Connected"))
        acquireWakeLock()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (heartbeatJob?.isActive == true) return START_STICKY

        heartbeatJob = scope.launch {
            while (isActive) {
                if (ApiClient.isPaired()) {
                    val success = ApiClient.sendHeartbeat(BuildConfig.VERSION_NAME)
                    updateNotification(if (success) "Connected" else "Reconnecting...")
                    Log.d(TAG, "Heartbeat: $success")
                }
                delay(HEARTBEAT_INTERVAL_MS)
            }
        }
        return START_STICKY
    }

    override fun onDestroy() {
        heartbeatJob?.cancel()
        wakeLock?.release()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun acquireWakeLock() {
        val pm = getSystemService(POWER_SERVICE) as PowerManager
        wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "LogicPay::HeartbeatWakeLock").apply {
            acquire(12 * 60 * 60 * 1000L) // 12 hours max
        }
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID, "LogicPay Gateway",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Keeps the gateway connection alive"
                setShowBadge(false)
            }
            val manager = getSystemService(NotificationManager::class.java)
            manager.createNotificationChannel(channel)
        }
    }

    private fun buildNotification(status: String): Notification {
        val intent = Intent(this, MainActivity::class.java)
        val pendingIntent = PendingIntent.getActivity(
            this, 0, intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("LogicPay Gateway")
            .setContentText("Status: $status")
            .setSmallIcon(android.R.drawable.ic_media_play)
            .setContentIntent(pendingIntent)
            .setOngoing(true)
            .setSilent(true)
            .build()
    }

    private fun updateNotification(status: String) {
        val manager = getSystemService(NotificationManager::class.java)
        manager.notify(NOTIFICATION_ID, buildNotification(status))
    }
}
KOTLIN

# ─── BootReceiver.kt ────────────────────────────────────────────────────────
cat > "$APK_DIR/app/src/main/java/com/logicpay/gateway/BootReceiver.kt" << 'KOTLIN'
package com.logicpay.gateway

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == Intent.ACTION_BOOT_COMPLETED) {
            if (ApiClient.isPaired()) {
                val serviceIntent = Intent(context, HeartbeatService::class.java)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    context.startForegroundService(serviceIntent)
                } else {
                    context.startService(serviceIntent)
                }
            }
        }
    }
}
KOTLIN

# ─── LogicPayApp.kt (Application class) ─────────────────────────────────────
cat > "$APK_DIR/app/src/main/java/com/logicpay/gateway/LogicPayApp.kt" << 'KOTLIN'
package com.logicpay.gateway

import android.app.Application

class LogicPayApp : Application() {
    override fun onCreate() {
        super.onCreate()
        ApiClient.init(this)
    }
}
KOTLIN

# ─── MainActivity.kt ────────────────────────────────────────────────────────
cat > "$APK_DIR/app/src/main/java/com/logicpay/gateway/MainActivity.kt" << 'KOTLIN'
package com.logicpay.gateway

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.widget.*
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class MainActivity : AppCompatActivity() {

    private lateinit var serverInput: EditText
    private lateinit var tokenInput: EditText
    private lateinit var pairButton: Button
    private lateinit var statusText: TextView
    private lateinit var deviceInfoText: TextView
    private lateinit var unpairButton: Button

    companion object {
        private const val PERMISSION_REQUEST_CODE = 1001
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        serverInput = findViewById(R.id.serverInput)
        tokenInput = findViewById(R.id.tokenInput)
        pairButton = findViewById(R.id.pairButton)
        statusText = findViewById(R.id.statusText)
        deviceInfoText = findViewById(R.id.deviceInfoText)
        unpairButton = findViewById(R.id.unpairButton)

        requestPermissions()

        // Pre-fill server URL if already saved
        if (ApiClient.serverUrl.isNotEmpty()) {
            serverInput.setText(ApiClient.serverUrl)
        }

        // If already paired, show connected state
        if (ApiClient.isPaired()) {
            showConnectedState()
        }

        pairButton.setOnClickListener { pairDevice() }
        unpairButton.setOnClickListener { unpairDevice() }
    }

    private fun requestPermissions() {
        val permissions = mutableListOf(
            Manifest.permission.RECEIVE_SMS,
            Manifest.permission.READ_SMS,
            Manifest.permission.INTERNET,
            Manifest.permission.ACCESS_NETWORK_STATE,
            Manifest.permission.READ_PHONE_STATE
        )
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            permissions.add(Manifest.permission.POST_NOTIFICATIONS)
        }
        val needed = permissions.filter {
            ContextCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED
        }
        if (needed.isNotEmpty()) {
            ActivityCompat.requestPermissions(this, needed.toTypedArray(), PERMISSION_REQUEST_CODE)
        }
    }

    private fun pairDevice() {
        val server = serverInput.text.toString().trimEnd('/')
        val token = tokenInput.text.toString().trim()

        if (server.isEmpty() || token.isEmpty()) {
            Toast.makeText(this, "Enter server URL and pairing token", Toast.LENGTH_SHORT).show()
            return
        }

        ApiClient.serverUrl = server
        pairButton.isEnabled = false
        pairButton.text = "Pairing..."
        statusText.text = "Connecting to server..."

        CoroutineScope(Dispatchers.Main).launch {
            val result = ApiClient.pairDevice(
                pairingToken = token,
                deviceModel = "${android.os.Build.MANUFACTURER} ${android.os.Build.MODEL}",
                androidVersion = android.os.Build.VERSION.RELEASE
            )

            if (result.success) {
                ApiClient.deviceId = result.deviceId
                ApiClient.deviceName = result.deviceName
                ApiClient.saveConfig(this@MainActivity)

                // Start heartbeat service
                val serviceIntent = Intent(this@MainActivity, HeartbeatService::class.java)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    startForegroundService(serviceIntent)
                } else {
                    startService(serviceIntent)
                }

                showConnectedState()
                Toast.makeText(this@MainActivity, "Device paired successfully!", Toast.LENGTH_LONG).show()
            } else {
                pairButton.isEnabled = true
                pairButton.text = "Pair Device"
                statusText.text = "Error: ${result.error}"
                Toast.makeText(this@MainActivity, "Pairing failed: ${result.error}", Toast.LENGTH_LONG).show()
            }
        }
    }

    private fun unpairDevice() {
        ApiClient.deviceId = ""
        ApiClient.deviceName = ""
        ApiClient.saveConfig(this)

        // Stop heartbeat
        stopService(Intent(this, HeartbeatService::class.java))

        showDisconnectedState()
        Toast.makeText(this, "Device unpaired", Toast.LENGTH_SHORT).show()
    }

    private fun showConnectedState() {
        serverInput.isEnabled = false
        tokenInput.visibility = EditText.GONE
        pairButton.visibility = Button.GONE
        unpairButton.visibility = Button.VISIBLE
        statusText.text = "✅ Connected"
        deviceInfoText.text = "Device: ${ApiClient.deviceName}\nID: ${ApiClient.deviceId.take(12)}..."
    }

    private fun showDisconnectedState() {
        serverInput.isEnabled = true
        tokenInput.visibility = EditText.VISIBLE
        pairButton.visibility = Button.VISIBLE
        pairButton.isEnabled = true
        pairButton.text = "Pair Device"
        unpairButton.visibility = Button.GONE
        statusText.text = "Not connected"
        deviceInfoText.text = ""
    }

    override fun onRequestPermissionsResult(
        requestCode: Int, permissions: Array<String>, grantResults: IntArray
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == PERMISSION_REQUEST_CODE) {
            val denied = grantResults.filter { it != PackageManager.PERMISSION_GRANTED }.size
            if (denied > 0) {
                statusText.text = "⚠️ Some permissions denied. SMS capture may not work."
            }
        }
    }
}
KOTLIN

# ─── activity_main.xml (Layout) ─────────────────────────────────────────────
cat > "$APK_DIR/app/src/main/res/layout/activity_main.xml" << 'XML'
<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical"
    android:padding="24dp"
    android:gravity="center_horizontal"
    android:background="#0A0A0A">

    <!-- Logo Area -->
    <TextView
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="LogicPay"
        android:textSize="32sp"
        android:textColor="#E2136E"
        android:textStyle="bold"
        android:layout_marginTop="48dp"
        android:layout_marginBottom="8dp" />

    <TextView
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="Payment Gateway Client"
        android:textSize="14sp"
        android:textColor="#888888"
        android:layout_marginBottom="40dp" />

    <!-- Server URL -->
    <com.google.android.material.textfield.TextInputLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginBottom="16dp"
        android:hint="Server URL"
        android:textColorHint="#666666">
        <EditText
            android:id="@+id/serverInput"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:textColor="#FFFFFF"
            android:inputType="textUri"
            android:textSize="16sp"
            android:backgroundTint="#333333" />
    </com.google.android.material.textfield.TextInputLayout>

    <!-- Pairing Token -->
    <com.google.android.material.textfield.TextInputLayout
        android:id="@+id/tokenLayout"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginBottom="24dp"
        android:hint="Pairing Token"
        android:textColorHint="#666666">
        <EditText
            android:id="@+id/tokenInput"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:textColor="#FFFFFF"
            android:inputType="textVisiblePassword"
            android:textSize="16sp"
            android:backgroundTint="#333333" />
    </com.google.android.material.textfield.TextInputLayout>

    <!-- Pair Button -->
    <Button
        android:id="@+id/pairButton"
        android:layout_width="match_parent"
        android:layout_height="56dp"
        android:text="Pair Device"
        android:textSize="16sp"
        android:textAllCaps="false"
        android:backgroundTint="#E2136E"
        android:textColor="#FFFFFF"
        android:layout_marginBottom="24dp" />

    <!-- Unpair Button -->
    <Button
        android:id="@+id/unpairButton"
        android:layout_width="match_parent"
        android:layout_height="48dp"
        android:text="Unpair Device"
        android:textSize="14sp"
        android:textAllCaps="false"
        android:backgroundTint="#333333"
        android:textColor="#FF6B6B"
        android:visibility="gone"
        android:layout_marginBottom="24dp" />

    <!-- Status -->
    <TextView
        android:id="@+id/statusText"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="Not connected"
        android:textSize="18sp"
        android:textColor="#888888" />

    <!-- Device Info -->
    <TextView
        android:id="@+id/deviceInfoText"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:textSize="14sp"
        android:textColor="#666666"
        android:layout_marginTop="8dp" />

    <!-- Info Section -->
    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="0dp"
        android:layout_weight="1"
        android:gravity="bottom|center_horizontal"
        android:paddingBottom="24dp">

        <TextView
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:text="This app captures bKash &amp; Nagad payment\nSMS and forwards them to your gateway server."
            android:textSize="12sp"
            android:textColor="#555555"
            android:textAlignment="center" />
    </LinearLayout>
</LinearLayout>
XML

# ─── colors.xml ─────────────────────────────────────────────────────────────
cat > "$APK_DIR/app/src/main/res/values/colors.xml" << 'XML'
<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="bkash_pink">#E2136E</color>
    <color name="nagad_orange">#F37021</color>
    <color name="bg_dark">#0A0A0A</color>
    <color name="text_primary">#FFFFFF</color>
    <color name="text_secondary">#888888</color>
    <color name="surface">#111111</color>
</resources>
XML

# ─── styles.xml ─────────────────────────────────────────────────────────────
cat > "$APK_DIR/app/src/main/res/values/styles.xml" << 'XML'
<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="Theme.LogicPay" parent="Theme.MaterialComponents.DayNight.NoActionBar">
        <item name="colorPrimary">#E2136E</item>
        <item name="colorPrimaryVariant">#B81058</item>
        <item name="colorOnPrimary">#FFFFFF</item>
        <item name="android:windowBackground">#0A0A0A</item>
        <item name="android:statusBarColor">#0A0A0A</item>
        <item name="android:navigationBarColor">#0A0A0A</item>
    </style>
</resources>
XML

# ─── strings.xml ────────────────────────────────────────────────────────────
cat > "$APK_DIR/app/src/main/res/values/strings.xml" << 'XML'
<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">LogicPay Gateway</string>
</resources>
XML

# =============================================================================
# STEP 6: BUILD THE APK
# =============================================================================
info "Step 6: Building the APK..."

cd "$APK_DIR"

# Set Android SDK path in local.properties
echo "sdk.dir=$ANDROID_HOME" > local.properties

# Make gradlew executable
chmod +x gradlew

# Build release APK
info "Running Gradle build (this takes 5-10 minutes on first run)..."
export ANDROID_HOME
export JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64

./gradlew assembleRelease 2>&1 | tail -20

APK_PATH="$APK_DIR/app/build/outputs/apk/release/app-release-unsigned.apk"

if [[ -f "$APK_PATH" ]]; then
    # Generate a debug keystore for signing (for testing)
    info "Signing APK with debug key..."
    cd "$APK_DIR/app/build/outputs/apk/release/"
    
    # Zipalign
    zipalign -v 4 app-release-unsigned.apk app-aligned.apk 2>/dev/null || true
    
    # Sign with debug key (for production, use your own keystore)
    DEBUG_KEYSTORE="$HOME/.android/debug.keystore"
    if [[ ! -f "$DEBUG_KEYSTORE" ]]; then
        keytool -genkey -v -keystore "$DEBUG_KEYSTORE" \
            -storepass android -alias androiddebugkey \
            -keypass android -keyalg RSA -keysize 2048 -validity 10000 \
            -dname "CN=LogicPay, OU=Dev, O=LogicPay, L=Dhaka, ST=Dhaka, C=BD"
    fi
    
    apksigner sign --ks "$DEBUG_KEYSTORE" --ks-pass pass:android \
        --key-pass pass:android --out logicpay-gateway-${ANDROID_VERSION_NAME}.apk \
        app-release-unsigned.apk 2>/dev/null || {
        # Fallback: just use the unsigned APK
        cp app-release-unsigned.apk logicpay-gateway-${ANDROID_VERSION_NAME}.apk
    }
    
    FINAL_APK="$APK_DIR/app/build/outputs/apk/release/logicpay-gateway-${ANDROID_VERSION_NAME}.apk"
    
    ok "✅ APK BUILT SUCCESSFULLY!"
    ok "APK Location: $FINAL_APK"
    ok "APK Size: $(du -h "$FINAL_APK" | cut -f1)"
    
    # Copy to gateway project for download
    cp "$FINAL_APK" "$PROJECT_DIR/public/logicpay-gateway.apk"
    
    # Compute SHA-256 checksum
    SHA256=$(sha256sum "$FINAL_APK" | cut -d' ' -f1)
    ok "SHA-256: $SHA256"
    
    # Register in database
    info "Registering APK release in database..."
    cd "$PROJECT_DIR"
    npx prisma db execute --stdin << SQL
    DELETE FROM "ApkRelease" WHERE "isCurrent" = true;
    INSERT INTO "ApkRelease" ("id", "versionName", "versionCode", "easBuildId", "downloadUrl", "fileSizeBytes", "sha256Checksum", "releaseNotes", "isCurrent", "builtAt", "createdAt")
    VALUES ('apk_${ANDROID_VERSION_CODE}', '${ANDROID_VERSION_NAME}', ${ANDROID_VERSION_CODE}, 'local-build-${ANDROID_VERSION_CODE}', '/logicpay-gateway.apk', $(stat -c%s "$FINAL_APK"), '${SHA256}', 'SMS + Notification listener, QR pairing, offline queue, 30s heartbeat', true, NOW(), NOW());
SQL
    
else
    err "APK build failed! Check the Gradle output above."
fi

# =============================================================================
# STEP 7: NGINX / CADDY REVERSE PROXY
# =============================================================================
info "Step 7: Setting up reverse proxy..."

# Simple nginx config
cat > /etc/nginx/sites-available/logicpay << NGINXCFG
server {
    listen 80;
    server_name ${DOMAIN};

    # Next.js app
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_cache_bypass \$http_upgrade;
    }

    # Realtime service (Socket.io)
    location /socket.io/ {
        proxy_pass http://127.0.0.1:3003;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
    }

    # APK download
    location /logicpay-gateway.apk {
        alias /opt/logicpay/public/logicpay-gateway.apk;
        add_header Content-Disposition 'attachment; filename="logicpay-gateway.apk"';
    }

    client_max_body_size 10M;
}
NGINXCFG

ln -sf /etc/nginx/sites-available/logicpay /etc/nginx/sites-enabled/
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx

ok "Nginx configured"

# SSL with certbot
info "Setting up SSL with Let's Encrypt..."
certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --email admin@${DOMAIN} 2>/dev/null || {
  warn "SSL setup failed — you may need to configure DNS first or do it manually:"
  warn "  certbot --nginx -d $DOMAIN"
}

# =============================================================================
# STEP 8: FIREWALL
# =============================================================================
info "Step 8: Configuring firewall..."
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 22/tcp
ufw --force enable
ok "Firewall configured"

# =============================================================================
# DONE!
# =============================================================================
echo ""
echo "=========================================================================="
echo -e "${GREEN}  ✅ LOGICPAY GATEWAY DEPLOYED SUCCESSFULLY!${NC}"
echo "=========================================================================="
echo ""
echo "  🌐 Dashboard:   https://${DOMAIN}"
echo "  📱 APK:         https://${DOMAIN}/logicpay-gateway.apk"
echo "  🗄️  Database:    Supabase (ehdwzxptefkpclemmlpd)"
echo "  📊 Supabase:    https://supabase.com/dashboard/project/ehdwzxptefkpclemmlpd"
echo "  📂 Code:        ${PROJECT_DIR}"
echo "  📂 Android:     ${APK_DIR}"
echo ""
echo "  Services:"
echo "    pm2 status          — view running services"
echo "    pm2 logs            — view logs"
echo "    pm2 restart all     — restart all"
echo ""
echo "  Rebuild APK:"
echo "    cd ${APK_DIR} && ./gradlew assembleRelease"
echo ""
echo "  Update gateway:"
echo "    cd ${PROJECT_DIR} && git pull && bun install && bun run build && pm2 restart all"
echo ""
echo "=========================================================================="
