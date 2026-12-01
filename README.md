# Neon Labyrinth

A neon arcade maze game built with React, TypeScript, and Canvas. Collect data shards and overdrive cores, evade four Sentinel Drones, and progress through three rotating sector layouts.

## Features

- Three maze layouts with progressively challenging Sentinel AI
- Relics, overdrive, scoring, lives, and persistent high scores
- Keyboard, touch, and swipe controls
- Pause, audio, CRT effect, and touch-control settings
- Responsive web interface and Android support through Capacitor

## Getting started

Requires Node.js and npm.

```bash
npm install
npm run dev
```

## Controls

- **Arrow keys / W, A, S, D:** Move
- **Enter / Space:** Start, confirm, or skip the ready screen
- **P / Escape:** Pause or resume
- **M:** Toggle audio
- **C:** Toggle the CRT effect
- **R:** Restart
- **Q:** Return to the title screen

On touch devices, use the on-screen controls or swipe on the playfield.

## Checks

```bash
npm test
npm run build
```

## Android

Build and synchronize the web app with the Android project:

```bash
npm run android:sync
```

Open the native project with:

```bash
npm run android:open
```
