# PhD Progress - Android app

## Build the APK (about 10 minutes the first time)
1. Install Android Studio (https://developer.android.com/studio). It includes the JDK and Android SDK.
2. Open Android Studio > Open > choose the `android` folder in this project. Wait for Gradle sync to finish.
3. Menu: Build > Build Bundle(s) / APK(s) > Build APK(s).
4. When it finishes, click "locate". The file is `android/app/build/outputs/apk/debug/app-debug.apk`.
5. Copy the APK to your phone, tap it, and allow "install unknown apps" when asked.

Or from a terminal (JDK 17 installed): `cd android && ./gradlew assembleDebug`

## Change the app later
Edit `www/index.html`, then run `npm install` (once) and `npx cap sync android`, and rebuild.

Your progress is saved on the phone (localStorage) and works offline.
