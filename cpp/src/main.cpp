#include "audio/WabiAudio.hpp"
#include "core/Constants.hpp"
#include "core/GameEngine.hpp"
#include "render/WabiRenderer.hpp"

#include "raylib.h"

#include <algorithm>
#include <cmath>
#include <string>

namespace {

std::string resolvePrefsPath() {
#if defined(__ANDROID__)
    const char* wd = GetWorkingDirectory();
    if (wd && wd[0] != '\0') {
        return std::string(wd) + "/wabi_sabi_prefs.cfg";
    }
    return "";
#else
    return "wabi_sabi_prefs.cfg";
#endif
}

kintsugi::Direction directionFromDelta(float dx, float dy) {
    if (std::abs(dx) >= std::abs(dy)) {
        return (dx > 0.0f) ? kintsugi::Direction::Right : kintsugi::Direction::Left;
    }
    return (dy > 0.0f) ? kintsugi::Direction::Down : kintsugi::Direction::Up;
}

} // namespace

int main(int argc, char** argv) {
    using namespace kintsugi;

    std::string screenshotPath;
    for (int i = 1; i < argc; ++i) {
        std::string arg = argv[i];
        const std::string prefix = "--screenshot=";
        if (arg.rfind(prefix, 0) == 0) {
            screenshotPath = arg.substr(prefix.size());
        }
    }

#if defined(__ANDROID__)
    SetConfigFlags(FLAG_MSAA_4X_HINT);
    InitWindow(0, 0, APP_TITLE);
#else
    SetConfigFlags(FLAG_WINDOW_RESIZABLE | FLAG_VSYNC_HINT);
    InitWindow(640, 680, "Kintsugi Labyrinth - Wabi-Sabi");
    SetWindowMinSize(420, 480);
#endif

    if (!IsWindowReady()) {
        return 1;
    }

    SetTargetFPS(60);
    SetExitKey(KEY_NULL); // Escape pauses instead of abruptly quitting

    GameEngine engine(resolvePrefsPath());
    WabiAudio audio;
    audio.init(engine.isMuted());

    WabiRenderer renderer;
    renderer.init();

    double accumulatorMs = 0.0;
    bool pointerDown = false;
    bool swipeConsumed = false;
    Vector2 swipeOrigin{0.0f, 0.0f};
    UiHitTargets lastUi{};
    int screenshotFrames = 0;

    if (!screenshotPath.empty()) {
        engine.startNewGame();
        engine.forcePlayingState();
        engine.setDirection(Direction::Left);
        for (int i = 0; i < 20; ++i) {
            engine.step(FIXED_DT_MS);
        }
    }

    while (!WindowShouldClose()) {
        const double rawDtMs = static_cast<double>(GetFrameTime()) * 1000.0;
        const double clampedDtMs = std::clamp(rawDtMs, 0.0, MAX_FRAME_DT_MS);

        // ---- Keyboard controls ----
        if (IsKeyPressed(KEY_UP) || IsKeyPressed(KEY_W))    engine.setDirection(Direction::Up);
        if (IsKeyPressed(KEY_DOWN) || IsKeyPressed(KEY_S))  engine.setDirection(Direction::Down);
        if (IsKeyPressed(KEY_LEFT) || IsKeyPressed(KEY_A))  engine.setDirection(Direction::Left);
        if (IsKeyPressed(KEY_RIGHT) || IsKeyPressed(KEY_D)) engine.setDirection(Direction::Right);

        if (IsKeyPressed(KEY_ENTER) || IsKeyPressed(KEY_SPACE)) {
            const GameState st = engine.gameState();
            if (st == GameState::Attract || st == GameState::GameOver) {
                engine.startNewGame();
            } else if (st == GameState::Ready) {
                engine.skipReady();
            } else if (st == GameState::Paused) {
                engine.togglePause();
            }
        }

        if (IsKeyPressed(KEY_P) || IsKeyPressed(KEY_ESCAPE)
#if defined(__ANDROID__)
            || IsKeyPressed(KEY_BACK)
#endif
        ) {
            const GameState st = engine.gameState();
            if (st == GameState::Playing || st == GameState::Ready ||
                st == GameState::CaptureFreeze || st == GameState::Paused) {
                engine.togglePause();
            }
        }

        if (IsKeyPressed(KEY_M)) {
            engine.toggleMute();
            audio.setMuted(engine.isMuted());
        }
        if (IsKeyPressed(KEY_T)) {
            engine.toggleTheme();
        }
        if (IsKeyPressed(KEY_R)) {
            engine.startNewGame();
        }
        if (IsKeyPressed(KEY_Q)) {
            engine.returnToAttract();
        }

        // ---- Pointer / Touch controls (pills, enso compass, swipe anywhere) ----
        const bool isPressed = IsMouseButtonPressed(MOUSE_BUTTON_LEFT);
        const bool isHeld = IsMouseButtonDown(MOUSE_BUTTON_LEFT);
        const bool isReleased = IsMouseButtonReleased(MOUSE_BUTTON_LEFT);
        const Vector2 ptr = GetMousePosition();

        if (isPressed) {
            bool uiHandled = false;

            if (CheckCollisionPointRec(ptr, lastUi.btnPause)) {
                engine.togglePause();
                uiHandled = true;
            } else if (CheckCollisionPointRec(ptr, lastUi.btnTheme)) {
                engine.toggleTheme();
                uiHandled = true;
            } else if (CheckCollisionPointRec(ptr, lastUi.btnMute)) {
                engine.toggleMute();
                audio.setMuted(engine.isMuted());
                uiHandled = true;
            } else if (CheckCollisionPointRec(ptr, lastUi.btnRestart)) {
                engine.startNewGame();
                uiHandled = true;
            } else if (lastUi.dpadVisible) {
                const float dx = ptr.x - lastUi.dpadCenter.x;
                const float dy = ptr.y - lastUi.dpadCenter.y;
                const float dist = std::hypot(dx, dy);
                if (dist >= 10.0f && dist <= lastUi.dpadRadius * 1.35f) {
                    engine.setDirection(directionFromDelta(dx, dy));
                    uiHandled = true;
                }
            }

            if (!uiHandled) {
                const GameState st = engine.gameState();
                if (st == GameState::Attract || st == GameState::GameOver) {
                    engine.startNewGame();
                } else if (st == GameState::Paused) {
                    engine.togglePause();
                } else if (st == GameState::Ready) {
                    engine.skipReady();
                } else {
                    pointerDown = true;
                    swipeConsumed = false;
                    swipeOrigin = ptr;
                }
            }
        }

        if (isHeld && pointerDown && !swipeConsumed) {
            const float dx = ptr.x - swipeOrigin.x;
            const float dy = ptr.y - swipeOrigin.y;
            if (std::hypot(dx, dy) >= 24.0f) {
                engine.setDirection(directionFromDelta(dx, dy));
                swipeOrigin = ptr;
                swipeConsumed = true;
            }
        }

        if (isReleased) {
            pointerDown = false;
            swipeConsumed = false;
        }

        // ---- Fixed-timestep simulation ----
        accumulatorMs += clampedDtMs;
        while (accumulatorMs >= FIXED_DT_MS) {
            engine.step(FIXED_DT_MS);
            accumulatorMs -= FIXED_DT_MS;
        }

        // ---- Audio dispatch ----
        audio.playEvents(engine.consumeAudioEvents());
        audio.updateAmbient(engine.ambientState(), engine.ambientTier());

        // ---- Render ----
        lastUi = renderer.render(engine, GetScreenWidth(), GetScreenHeight());

        if (!screenshotPath.empty()) {
            screenshotFrames++;
            if (screenshotFrames >= 2) {
                TakeScreenshot(screenshotPath.c_str());
                break;
            }
        }
    }

    renderer.shutdown();
    audio.shutdown();
    CloseWindow();
    return 0;
}
