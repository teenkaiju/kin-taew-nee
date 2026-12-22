# kotlinx.serialization
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.**
-keepclassmembers class kotlinx.serialization.json.** { *** Companion; }
-keep,includedescriptorclasses class com.kintaewnee.shop.**$$serializer { *; }
-keepclassmembers class com.kintaewnee.shop.** { *** Companion; kotlinx.serialization.KSerializer serializer(...); }
