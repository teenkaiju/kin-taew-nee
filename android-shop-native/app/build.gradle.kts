plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
    id("org.jetbrains.kotlin.plugin.serialization")
}

// Client ID แบบ Web ของ Google (ไม่ใช่ความลับ) · ว่าง = แอปถามจาก GET /auth/config ของเซิร์ฟเวอร์
val googleWebClientId = (project.findProperty("ktn.googleWebClientId") as String?) ?: ""

android {
    namespace = "com.kintaewnee.shop"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.kintaewnee.shop"
        minSdk = 26
        // Google Play รับแอปใหม่ที่ตั้งเป้า API 36 ขึ้นไปเท่านั้น (ตั้งแต่ 31 ส.ค. 2026)
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0"
        buildConfigField("String", "GOOGLE_WEB_CLIENT_ID", "\"$googleWebClientId\"")
        // ตัวเลือก ktn.* ของชุดทดสอบ: เปิดเฉพาะ debug และ smoke · ตัวที่ลงสโตร์เป็น false เสมอ
        buildConfigField("boolean", "TEST_HOOKS", "false")
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            // ยังไม่มีกุญแจเซ็นของจริง: ใช้กุญแจ debug ไปก่อน (ลงเครื่องตัวเอง/แจกเพื่อนได้ · ขึ้น Play Store ต้องตั้งกุญแจจริง)
            signingConfig = signingConfigs.getByName("debug")
        }
        debug { buildConfigField("boolean", "TEST_HOOKS", "true") }
        // เหมือน release ทุกอย่าง (R8 ย่อโค้ด) แต่ต่อหลังบ้านจำลองได้ · ใช้ใน android-release-check.yml เท่านั้น ห้ามแจกหรือลงสโตร์
        create("smoke") {
            initWith(getByName("release"))
            signingConfig = signingConfigs.getByName("debug")
            matchingFallbacks += "release"
            buildConfigField("boolean", "TEST_HOOKS", "true")
        }
    }
    sourceSets.getByName("smoke").manifest.srcFile("src/debug/AndroidManifest.xml")
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
        freeCompilerArgs += listOf(
            "-opt-in=androidx.compose.material3.ExperimentalMaterial3Api",
            "-opt-in=androidx.compose.foundation.ExperimentalFoundationApi",
            "-opt-in=androidx.compose.foundation.layout.ExperimentalLayoutApi",
        )
    }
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

    // ตำแหน่ง · QR โต๊ะ
    implementation("com.google.android.gms:play-services-location:21.3.0")
    implementation("com.google.zxing:core:3.5.3")

    // แผนที่ปักหมุดร้าน/จุดส่ง (OpenFreeMap ชุดเดียวกับเว็บ ไม่ต้องใช้กุญแจ)
    implementation("org.maplibre.gl:android-sdk:11.8.0")
}
