
PHONE-ONLY APK BUILD USING GITHUB ACTIONS
=========================================
1. Create a GitHub account and a NEW repository.
2. Extract this ZIP, then upload the CONTENTS (including the hidden .github folder)
   to the repository root. Ensure package.json and android/ are at the root.
3. On GitHub, open the repository -> Actions.
4. Select "Build Brahmani Milk Dairy Android APK" -> Run workflow.
   (It also runs automatically after a push to the main branch.)
5. Wait for the workflow to finish successfully.
6. Open the completed workflow run -> Artifacts -> download
   Brahmani-Milk-Dairy-debug-APK.
7. Extract the downloaded artifact ZIP. It contains app-debug.apk.
8. Transfer app-debug.apk to the Android tablet and install it.
   You may need to allow installation from that file manager/browser.

This is a DEBUG APK for testing, not a signed release for Play Store.
Keep a separate backup of existing dairy data before installing/testing.
