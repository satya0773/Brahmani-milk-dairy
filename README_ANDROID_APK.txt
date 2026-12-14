Brahmani Milk Dairy, Gundau - Android APK & Android Studio Build Guide
=========================================================================

Android Studio और APK बनाने की पूरी विधि (12-inch Tablet Landscape + Portrait Support):

जरूरी सॉफ्टवेयर:
1. Node.js (20 या 22 LTS): https://nodejs.org/
2. Android Studio (JDK 17+ और Android SDK 35 सहित): https://developer.android.com/studio

तरीका A — Android Studio से APK बनाएं (सबसे आसान):
1. इस ZIP फ़ाइल को किसी फ़ोल्डर (जैसे C:\BrahmaniDairyAndroid) में Extract करें।
2. उस फ़ोल्डर में Command Prompt खोलकर ये कमांड चलाएं:
   npm install
   npm run build
   npx cap sync android
   npx cap open android
3. Android Studio में प्रोजेक्ट खुलने के बाद Gradle Sync पूरा होने दें।
4. ऊपर मेनू में Build -> Build Bundle(s) / APK(s) -> Build APK(s) पर क्लिक करें।
   (Release APK के लिए Build -> Generate Signed Bundle / APK चुनें)

तरीका B — एक क्लिक में Debug APK बनाएं:
- फ़ोल्डर में मौजूद "BUILD_ANDROID_APK.bat" पर Double-Click करें।
- तैयार APK यहाँ मिलेगी:
  android\app\build\outputs\apk\debug\app-debug.apk

Android फीचर्स:
- 12-inch Android Tablet पर Portrait और Landscape दोनों मोड में साफ लेआउट।
- पूरा ऑफलाइन डेटाबेस + JSON Backup / Smart Merge Sync (Windows <-> Android)।
- Print बटन सीधे Android Print Dialog खोलता है, और PDF / Excel सीधे Share व Save होते हैं।
