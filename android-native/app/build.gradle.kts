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

// เลขเวอร์ชันที่คนเห็นอยู่ที่ versions.json รากโปรเจกต์ (แอปละ 1 เลข ใช้ร่วม iOS, Android และเว็บ · docs/RELEASE-APPS.md)
// หาไฟล์ขึ้นไปทีละชั้น จึงไม่ผูกกับที่ตั้งโฟลเดอร์แอป
val versionsJson = generateSequence(rootDir) { it.parentFile }.map { it.resolve("versions.json") }.firstOrNull { it.isFile }
val versionFromFile = versionsJson?.let { (groovy.json.JsonSlurper().parse(it) as Map<*, *>)["customer"] as Map<*, *>? }?.get("version") as String?

// GitHub Actions (.github/workflows/release-apps.yml) ส่งมาด้วย -Pktn.versionName= -Pktn.versionCode= (เลขบิลด์) · สร้างเองในเครื่อง = เลขจาก versions.json · บิลด์ 1
val ktnVersionName = (project.findProperty("ktn.versionName") as String?)?.takeIf { it.isNotBlank() } ?: versionFromFile ?: "0.0.0"
val ktnVersionCode = (project.findProperty("ktn.versionCode") as String?)?.toIntOrNull() ?: 1

// กุญแจเซ็นแอปสำหรับ Play Store (upload key): อ่านจากตัวแปรแวดล้อมที่ GitHub Actions ตั้งจาก secrets
// ไม่มี = เซ็นด้วยกุญแจ debug เหมือนเดิม (ลงเครื่องตัวเอง/แจกเพื่อนได้ แต่ส่ง Play Store ไม่ได้) · ห้ามใส่กุญแจใน repo
val releaseKeystore = System.getenv("KTN_KEYSTORE_FILE")?.takeIf { it.isNotBlank() && file(it).exists() }

android {
    namespace = "com.kintaewnee.customer"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.kintaewnee.customer"
        minSdk = 26
        // Google Play รับแอปใหม่ที่ตั้งเป้า API 36 ขึ้นไปเท่านั้น (ตั้งแต่ 31 ส.ค. 2026)
        targetSdk = 36
        versionCode = ktnVersionCode
        versionName = ktnVersionName
        buildConfigField("String", "GOOGLE_WEB_CLIENT_ID", "\"$googleWebClientId\"")
        // ตัวเลือก ktn.* ของชุดทดสอบ: เปิดเฉพาะ debug และ smoke · ตัวที่ลงสโตร์เป็น false เสมอ
        buildConfigField("boolean", "TEST_HOOKS", "false")
        buildConfigField("boolean", "FIREBASE", hasFirebase.toString())
    }

    signingConfigs {
        if (releaseKeystore != null) {
            create("upload") {
                storeFile = file(releaseKeystore)
                storePassword = System.getenv("KTN_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("KTN_KEY_ALIAS")
                keyPassword = System.getenv("KTN_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            // มีกุญแจจริงจาก secrets = เซ็นด้วยกุญแจนั้น · ไม่มี = กุญแจ debug (ขึ้น Play Store ไม่ได้)
            signingConfig = if (releaseKeystore != null) signingConfigs.getByName("upload") else signingConfigs.getByName("debug")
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
    // อ่านตัวหนังสือบนสลิปในเครื่อง (store/SlipReader.kt) · Tesseract 5 สัญญาอนุญาต Apache 2.0 มาจาก JitPack (settings.gradle.kts)
    implementation("cz.adaptech.tesseract4android:tesseract4android:4.9.0")

    // แผนที่ OpenStreetMap ผ่าน OpenFreeMap (ฟรี ไม่ต้องมี key)
    // ตัวจริงใช้ OpenGL (รองรับเครื่องเก่ากว่า) · ตัว debug ใช้ Vulkan เพราะ OpenGL ในเครื่องจำลองไม่วาดชื่อสถานที่ (maplibre-native #3648)
    debugImplementation("org.maplibre.gl:android-sdk-vulkan:12.3.1")
    releaseImplementation("org.maplibre.gl:android-sdk-opengl:12.3.1")
    "smokeImplementation"("org.maplibre.gl:android-sdk-opengl:12.3.1")

    // แจ้งเตือน (ใช้จริงเมื่อมี google-services.json)
    implementation(platform("com.google.firebase:firebase-bom:33.7.0"))
    implementation("com.google.firebase:firebase-messaging")

    testImplementation("junit:junit:4.13.2")
}
