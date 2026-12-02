# Kintsugi Labyrinth — C++17 / raylib Wabi-Sabi Edition

A minimalist **Wabi-Sabi** redesign of the arcade maze game built from scratch in **C++17 + raylib + CMake**, targeting both **Windows Desktop** and **Android NDK NativeActivity**.

## Wabi-Sabi Design Principles Implemented

* **Tactile Natural Palettes (`[T]` to toggle):** *Washi Daylight* (warm rice paper, sumi ink, earth mineral pigments, kintsugi gold) and *Sumi-e Dusk* (charcoal ink paper, pale stone, warm gold).
* **Organic Imperfection:** Offscreen procedural washi paper texture with mulberry fibers, raked zen sand (*karesansui*) ripples, and hand-brushed stone walls with subtle stroke-width variation.
* **Impermanence & Path Patina:** Walking through corridors leaves a soft dissolving ink trail and fading tile patina.
* ***Kintsugi* Golden Repair:** Taking damage or completing a garden cracks nearby stone walls and fills the seams with luminous gold veins that remain as quiet history.
* **Four Mineral-Pigment Ink Spirits:** *Aka* (Vermilion — Direct), *Ai* (Indigo — Flanker), *Odo* (Ochre — Pincher), and *Koke* (Moss — Guardian).
* **Procedural Acoustic Audio:** Zero external sound files—44.1 kHz Japanese Yo pentatonic plucked koto chimes, bamboo wind chimes, and resonant singing-bowl Stillness hum synthesized in memory.

## Controls

* **Arrow keys / W, A, S, D** (or **Swipe / Touch Compass** on touchscreens): Move
* **Enter / Space / Tap:** Start, resume, or skip intro
* **P / Escape:** Pause / Stillness
* **T:** Toggle Washi Daylight / Sumi-e Dusk theme
* **M:** Toggle sound
* **R:** Restart
* **Q:** Return to title

## Build & Run (Windows Desktop)

```powershell
cmake -S cpp -B cpp/build -G Ninja
cmake --build cpp/build
.\cpp\build\kintsugi_tests.exe
.\cpp\build\kintsugi_labyrinth.exe
```

## Build Native Android APK (NDK + Gradle)

```powershell
.\android\gradlew.bat -p cpp/android assembleDebug
```

Output APK: `cpp/android/app/build/outputs/apk/debug/app-debug.apk`
