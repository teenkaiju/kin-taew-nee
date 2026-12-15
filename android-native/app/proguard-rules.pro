# kotlinx.serialization
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.**
-keepclassmembers class kotlinx.serialization.json.** { *** Companion; }
-keep,includedescriptorclasses class com.kintaewnee.customer.**$$serializer { *; }
-keepclassmembers class com.kintaewnee.customer.** { *** Companion; kotlinx.serialization.KSerializer serializer(...); }
