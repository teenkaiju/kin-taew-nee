# kotlinx.serialization
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.**
-keepclassmembers class kotlinx.serialization.json.** { *** Companion; }
-keep,includedescriptorclasses class com.kintaewnee.customer.**$$serializer { *; }
-keepclassmembers class com.kintaewnee.customer.** { *** Companion; kotlinx.serialization.KSerializer serializer(...); }

# ตัวอ่านสลิป (Tesseract): โค้ดเครื่องเรียกชื่อคลาสและช่องพวกนี้ตรง ๆ
-keep class com.googlecode.tesseract.android.** { *; }
-keep class com.googlecode.leptonica.android.** { *; }
