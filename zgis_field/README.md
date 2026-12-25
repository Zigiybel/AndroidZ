# ZGIS Field (Android APK)

A light, offline-first field mapping app that goes with ZGIS desktop. It is a separate app: the desktop ZGIS
(Python, geopandas, rasterio) cannot run on Android, so the phone app does the field part and ZGIS does the analysis.

## What it does
- Built-in offline world map; optional online basemaps (OpenStreetMap, Esri satellite, OpenTopoMap)
- GPS position with accuracy circle; add vertices at your GPS position
- Collect points, lines and areas with attributes (name, category, notes, plus your own fields); edit and delete
- Measure distance, area and perimeter on the map
- Import GeoJSON, KML and CSV (lat/lon columns); show labels from any field
- Export field data as GeoJSON or CSV (with WKT, length and area), share by WhatsApp, e-mail, Drive...
- Data is stored on the phone. Open the exported GeoJSON/CSV in ZGIS desktop (File > Add vector layer / Import CSV).

## Build the APK (no Android Studio needed)
1. Create a GitHub repository and upload everything in this folder (keep the `.github` folder).
2. Open the repository > Actions > "Build ZGIS Field APK" > Run workflow (it also runs on every push).
3. When it finishes (about 5 to 8 minutes) download the artifact "ZGIS-Field-APK" and unzip it: `app-debug.apk`.
4. Copy the APK to the phone and open it. Android asks to allow installing from this source; allow it.

This is a debug-signed APK, good for your own phone and for training. For Google Play you need a release build signed with your own key.

## Build on your PC instead
Needs Node 20, Java 17 and Android Studio (for the SDK):
```
npm install
npx cap add android
python patch_manifest.py
npx capacitor-assets generate --android --iconBackgroundColor "#06293a" --iconBackgroundColorDark "#06293a"
npx cap sync android
cd android && gradlew assembleDebug
```
The APK is in `android/app/build/outputs/apk/debug/`.

## Try it without building
Serve the `www` folder over HTTPS (for example GitHub Pages) and open it in Chrome on the phone: "Add to Home screen"
installs it as a web app that works offline (GPS needs HTTPS).

## Status
Tested here: the app logic in a browser engine (collecting points, lines and areas, measuring, CSV/KML import, CSV export),
and the Capacitor project generation and icon creation. NOT tested: the Gradle APK build and running on a real phone
(the Android SDK cannot be downloaded in this environment), live GPS, and sharing files on Android.
Out of scope: raster layers, the ZGIS toolbox and ZSWAT on the phone.
