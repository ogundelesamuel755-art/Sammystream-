# SammyStream Android

**Watch. Stream. Create. Connect.**

Native Android (Kotlin + Jetpack Compose + Material 3) global entertainment, video sharing, cinema streaming, and live broadcasting platform.

## Project Structure

- `app/src/main/java/com/example/`
  - `MainActivity.kt` — Edge-to-edge activity, Credential Manager auth gating, adaptive `NavigationBar` / `NavigationRail`, and `NavHost` routing.
  - `data/` — `AuthManager.kt`, `SammyUserRepository.kt`, `SammyContentRepository.kt`, `PreferencesManager.kt`, `CatalogSeedData.kt`, `FirestoreErrorHandler.kt`, `model/SammyModels.kt`.
  - `ui/theme/` — `Color.kt`, `Type.kt`, `Theme.kt`.
  - `ui/components/SammyComponents.kt` — Media3 ExoPlayer wrapper, brand header, poster/video/live cards, and report dialog.
  - `ui/screens/` — `AuthScreen.kt`, `HomeScreen.kt`, `ExploreAndMoviesScreens.kt`, `LiveScreens.kt`, `UploadAndVideoPlayerScreens.kt`, `SubscriptionsAndProfileScreens.kt`, `CreatorStudioAndAdminScreens.kt`.
  - `ui/viewmodel/SammyViewModel.kt` — Reactive state flows, personalized feed ranking, live chat, studio, and admin actions.
- `app/src/main/res/` — Adaptive launcher icons (`mipmap-*`), bespoke artwork (`drawable/`), bundled fonts (`font/outfit.ttf`, `font/plus_jakarta_sans.ttf`), strings, and Firebase applet config.
- `gradle/libs.versions.toml`, `build.gradle.kts`, `app/build.gradle.kts`, `settings.gradle.kts`, `gradlew`, `gradle/wrapper/` — Gradle build configuration.
- `firestore.rules`, `firestore.test.js`, `firebase.json`, `firebase-blueprint.json` — Cloud Firestore security rules, schema blueprint, and emulator unit tests.

## Firebase Configuration Requirements

1. **`app/google-services.json`**: Included for the provisioned Firebase project (`gen-lang-client-0651010936`). If you connect your own Firebase project, replace this file from your Firebase Console and register your local debug/release keystore SHA-1 and SHA-256 fingerprints so Credential Manager Google Sign-In succeeds.
2. **`app/src/main/res/values/firebase_applet_config.xml`**: Defines `firestore_database_id` targeting the provisioned Firestore database (`ai-studio-android-sammystr-0d505d34-bdb4-4614-877d-65f49a64a0a6`).
3. **`firestore.rules`**: Deploy rules via `firebase deploy --only firestore:rules` if using a separate Firebase project.
4. **Optional Services**: To enable multi-viewer WebRTC/HLS live video relay, Firebase Storage binary video uploads, or Email/Password Auth, configure a LiveKit/Agora server token endpoint or enable those products in the Firebase Console.

## Building in Android Studio

1. Open the exported project folder in Android Studio (Arctic Fox / Ladybug / Meerkat or newer with JDK 17+).
2. Let Gradle sync using the included wrapper (`./gradlew`).
3. Run `./gradlew :app:assembleDebug` or launch directly on an Android device/emulator (minSdk 24, targetSdk 36).
