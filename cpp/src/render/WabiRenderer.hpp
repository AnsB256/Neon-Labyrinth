#pragma once

#include "core/GameEngine.hpp"
#include "render/WabiPalette.hpp"
#include "raylib.h"

#include <unordered_map>

namespace kintsugi {

struct UiHitTargets {
    Rectangle mazeRect{};
    Rectangle btnPause{};
    Rectangle btnTheme{};
    Rectangle btnMute{};
    Rectangle btnRestart{};
    Rectangle dpadCenter{};
    float dpadRadius = 0.0f;
    bool dpadVisible = false;
};

/**
 * Minimalist Wabi-Sabi raylib renderer:
 * - Caches procedural washi paper texture & hand-brushed sumi-ink maze walls per (layout, theme)
 * - Renders path patina, Kintsugi gold wall repair veins, expanding water/ink ripples,
 *   expressive mineral-pigment ink spirits, seasonal relics, and generous Ma (negative space) HUD.
 */
class WabiRenderer {
public:
    WabiRenderer() = default;
    ~WabiRenderer();

    WabiRenderer(const WabiRenderer&) = delete;
    WabiRenderer& operator=(const WabiRenderer&) = delete;

    void init();
    void shutdown();

    UiHitTargets render(const GameEngine& engine, int screenWidth, int screenHeight);

private:
    struct CachedMaze {
        Texture2D normal{};
        Texture2D flash{};
        bool loaded = false;
    };

    std::unordered_map<int, CachedMaze> mazeCache_;
    bool initialized_ = false;

    CachedMaze& getOrCreateMaze(int layoutIndex, ThemeMode theme);
    Texture2D bakeMazeTexture(int layoutIndex, const WabiPalette& pal, bool flash) const;
    void drawKintsugiScars(const GameEngine& engine, const WabiPalette& pal, const Rectangle& mazeRect, float scale) const;
    void drawPatina(const GameEngine& engine, const WabiPalette& pal, const Rectangle& mazeRect, float scale) const;
    void drawCollectibles(const GameEngine& engine, const WabiPalette& pal, const Rectangle& mazeRect, float scale) const;
    void drawRipples(const GameEngine& engine, const WabiPalette& pal, const Rectangle& mazeRect, float scale) const;
    void drawRelic(const ActiveRelic& relic, const WabiPalette& pal, const Rectangle& mazeRect, float scale, double clockMs) const;
    void drawRelicGlyph(RelicType type, Vector2 center, float radius, const WabiPalette& pal) const;
    void drawTraveler(const GameEngine& engine, const WabiPalette& pal, const Rectangle& mazeRect, float scale) const;
    void drawSpirits(const GameEngine& engine, const WabiPalette& pal, const Rectangle& mazeRect, float scale) const;
    void drawFloatingScores(const GameEngine& engine, const WabiPalette& pal, const Rectangle& mazeRect, float scale) const;
    void drawHud(const GameEngine& engine, const WabiPalette& pal, int screenW, int screenH, UiHitTargets& ui) const;
    void drawOverlay(const GameEngine& engine, const WabiPalette& pal, const Rectangle& mazeRect, float scale) const;
    void drawMinimalTouchRing(const GameEngine& engine, const WabiPalette& pal, UiHitTargets& ui) const;
};

} // namespace kintsugi
