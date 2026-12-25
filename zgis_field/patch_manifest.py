"""Adds the location permissions to the generated Android project (run by the CI workflow)."""
import re, pathlib
p = pathlib.Path("android/app/src/main/AndroidManifest.xml")
t = p.read_text(encoding="utf-8")
add = """    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
    <uses-feature android:name="android.hardware.location.gps" android:required="false" />
"""
if "ACCESS_FINE_LOCATION" not in t:
    t = t.replace("</manifest>", add + "</manifest>")
    p.write_text(t, encoding="utf-8")
print("manifest ok")
