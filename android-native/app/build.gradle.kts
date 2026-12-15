plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
    id("org.jetbrains.kotlin.plugin.serialization")
}

// แจ้งเตือน (Firebase Cloud Messaging): เปิดเองเมื่อวางไฟล์ app/google-services.json จาก Firebase · ไม่มีไฟล์ = ปิดไว้ แอปยังทำงานปกติ
val hasFirebase = file("google-services.json").exists()
if (hasFirebase) apply(plugin = "com.google.gms.google-services")

// Client ID แบบ Web ของ Google (ไม่ใช่ความลับ) · ว่าง = แอปถามจาก GET /auth/config ของเซิร์ฟเวอร์
val googleWebClientId = (project.findProperty("ktn.googleWebClientId") as String?) ?: ""

// กุญแจเซ็นแอปที่คงที่ (= กุญแจอัปโหลด Play Store) อ่านจากตัวแปรสภาพแวดล้อม/GitHub Secrets เท่านั้น ห้ามใส่ไฟล์กุญแจใน repo
// ล็อกอิน Google ในแอปผูกกับ SHA-1 ของกุญแจที่เซ็น · ไม่มีกุญแจนี้ เครื่อง CI จะสร้างกุญแจ debug ใหม่ทุกครั้ง → SHA-1 เปลี่ยน → ล็อกอิน Google ไม่ผ่าน
val keystorePath = System.getenv("ANDROID_KEYSTORE_PATH") ?: ""
val hasUploadKey = keystorePath.isNotEmpty() && file(keystorePath).exists()

android {
    namespace = "com.kintaewnee.customer"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.kintaewnee.customer"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "0.1.0"
        buildConfigField("String", "GOOGLE_WEB_CLIENT_ID", "\"$googleWebClientId\"")
        buildConfigField("boolean", "FIREBASE", hasFirebase.toString())
    }

    signingConfigs {
        if (hasUploadKey) {
            create("upload") {
                storeFile = file(keystorePath)
                storePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("ANDROID_KEY_ALIAS")
                keyPassword = System.getenv("ANDROID_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        debug {
            if (hasUploadKey) signingConfig = signingConfigs.getByName("upload")
        }
        release {
            isMinifyEnabled = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            // มีกุญแจอัปโหลด = เซ็นด้วยกุญแจนั้น (ส่ง Play ได้) · ไม่มี = กุญแจ debug (ลงเครื่องตัวเองได้ ส่ง Play ไม่ได้)
            signingConfig = signingConfigs.getByName(if (hasUploadKey) "upload" else "debug")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    buildFeatures {
        compose = true
        buildConfig = true
    }
    packaging { resources.excludes += "/META-INF/{AL2.0,LGPL2.1}" }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2024.12.01")
    implementation(composeBom)
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("androidx.compose.animation:animation")
    debugImplementation("androidx.compose.ui:ui-tooling")

    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.8.7")
    implementation("androidx.lifecycle:lifecycle-process:2.8.7")
    implementation("androidx.navigation:navigation-compose:2.8.5")
    implementation("androidx.security:security-crypto:1.1.0-alpha06")
    implementation("androidx.exifinterface:exifinterface:1.3.7")

    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.7.3")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-play-services:1.9.0")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("io.coil-kt:coil-compose:2.7.0")

    // ล็อกอิน Google (Credential Manager)
    implementation("androidx.credentials:credentials:1.3.0")
    implementation("androidx.credentials:credentials-play-services-auth:1.3.0")
    implementation("com.google.android.libraries.identity.googleid:googleid:1.1.1")

    // ตำแหน่ง · QR (สร้าง QR พร้อมเพย์ + อ่าน QR บนสลิปในเครื่อง)
    implementation("com.google.android.gms:play-services-location:21.3.0")
    implementation("com.google.zxing:core:3.5.3")
    implementation("com.caverock:androidsvg-aar:1.4")

    // แจ้งเตือน (ใช้จริงเมื่อมี google-services.json)
    implementation(platform("com.google.firebase:firebase-bom:33.7.0"))
    implementation("com.google.firebase:firebase-messaging")

    testImplementation("junit:junit:4.13.2")
}
