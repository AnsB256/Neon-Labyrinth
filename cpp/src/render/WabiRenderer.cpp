#include "WabiRenderer.hpp"

#include "core/Constants.hpp"
#include "core/MapData.hpp"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <string>

namespace kintsugi {

namespace {

constexpr float PI_F = 3.14159265358979323846f;

uint32_t hash32(uint32_t x) {
    x ^= x >> 16;
    x *= 0x7feb352du;
    x ^= x >> 15;
    x *= 0x846ca68bu;
    x ^= x >> 16;
    return x;
}

float hashUnit(uint32_t seed) {
    return static_cast<float>(hash32(seed) & 0xFFFFu) / 65535.0f;
}

float hashSigned(uint32_t seed) {
    return hashUnit(seed) * 2.0f - 1.0f;
}

Color withAlpha(Color c, float alpha01) {
    const int a = std::clamp(static_cast<int>(std::round(alpha01 * 255.0f)), 0, 255);
    return Color{c.r, c.g, c.b, static_cast<unsigned char>(a)};
}

Color scaleAlpha(Color c, float factor) {
    const int a = std::clamp(static_cast<int>(std::round(static_cast<float>(c.a) * factor)), 0, 255);
    return Color{c.r, c.g, c.b, static_cast<unsigned char>(a)};
}

Vector2 tileToScreen(double tx, double ty, const Rectangle& mazeRect, float scale) {
    return Vector2{
        mazeRect.x + static_cast<float>(tx * TILE_SIZE) * scale,
        mazeRect.y + static_cast<float>(ty * TILE_SIZE) * scale
    };
}

void drawCenteredText(const char* text, float cx, float y, int fontSize, Color color) {
    const int w = MeasureText(text, fontSize);
    DrawText(text, static_cast<int>(std::round(cx - w * 0.5f)), static_cast<int>(std::round(y)), fontSize, color);
}

void drawPillButton(Rectangle rect, const char* label, int fontSize, Color ink, Color border, bool active) {
    if (active) {
        DrawRectangleRounded(rect, 0.45f, 6, withAlpha(border, 0.16f));
    }
    DrawRectangleRoundedLinesEx(rect, 0.45f, 6, 1.0f, border);
    const int tw = MeasureText(label, fontSize);
    const int tx = static_cast<int>(rect.x + (rect.width - tw) * 0.5f);
    const int ty = static_cast<int>(rect.y + (rect.height - fontSize) * 0.5f);
    DrawText(label, tx, ty, fontSize, ink);
}

} // namespace

WabiRenderer::~WabiRenderer() {
    shutdown();
}

void WabiRenderer::init() {
    initialized_ = true;
}

void WabiRenderer::shutdown() {
    if (!initialized_) return;
    for (auto& [key, entry] : mazeCache_) {
        if (entry.loaded) {
            UnloadTexture(entry.normal);
            UnloadTexture(entry.flash);
            entry.loaded = false;
        }
    }
    mazeCache_.clear();
    initialized_ = false;
}

WabiRenderer::CachedMaze& WabiRenderer::getOrCreateMaze(int layoutIndex, ThemeMode theme) {
    const int key = layoutIndex * 4 + static_cast<int>(theme);
    auto& entry = mazeCache_[key];
    if (!entry.loaded) {
        const WabiPalette pal = getWabiPalette(theme);
        entry.normal = bakeMazeTexture(layoutIndex, pal, false);
        entry.flash = bakeMazeTexture(layoutIndex, pal, true);
        entry.loaded = true;
    }
    return entry;
}

namespace {

// OpenGL 1.1 strictly requires power-of-two texture dimensions (glTexImage2D rejects NPOT sizes)
constexpr int MAZE_TEX_POT_SIZE = 1024;

void blendPixel(Image& img, int x, int y, Color src, float coverage = 1.0f) {
    if (x < 0 || x >= img.width || y < 0 || y >= img.height) return;
    const float a = (static_cast<float>(src.a) / 255.0f) * std::clamp(coverage, 0.0f, 1.0f);
    if (a <= 0.001f) return;

    auto* pixels = static_cast<Color*>(img.data);
    Color& dst = pixels[y * img.width + x];
    const float invA = 1.0f - a;
    dst.r = static_cast<unsigned char>(std::clamp(src.r * a + dst.r * invA, 0.0f, 255.0f));
    dst.g = static_cast<unsigned char>(std::clamp(src.g * a + dst.g * invA, 0.0f, 255.0f));
    dst.b = static_cast<unsigned char>(std::clamp(src.b * a + dst.b * invA, 0.0f, 255.0f));
    dst.a = 255;
}

void drawImageSoftDisc(Image& img, float cx, float cy, float radius, Color color) {
    const int minX = std::max(0, static_cast<int>(std::floor(cx - radius - 1.0f)));
    const int maxX = std::min(img.width - 1, static_cast<int>(std::ceil(cx + radius + 1.0f)));
    const int minY = std::max(0, static_cast<int>(std::floor(cy - radius - 1.0f)));
    const int maxY = std::min(img.height - 1, static_cast<int>(std::ceil(cy + radius + 1.0f)));

    for (int y = minY; y <= maxY; ++y) {
        for (int x = minX; x <= maxX; ++x) {
            const float d = std::hypot(static_cast<float>(x) + 0.5f - cx, static_cast<float>(y) + 0.5f - cy);
            if (d <= radius + 0.75f) {
                const float cov = std::clamp(radius + 0.5f - d, 0.0f, 1.0f);
                blendPixel(img, x, y, color, cov);
            }
        }
    }
}

void drawImageSoftLine(Image& img, Vector2 a, Vector2 b, float thickness, Color color) {
    const float halfW = thickness * 0.5f;
    const float dx = b.x - a.x;
    const float dy = b.y - a.y;
    const float lenSq = dx * dx + dy * dy;
    if (lenSq < 0.0001f) {
        drawImageSoftDisc(img, a.x, a.y, halfW, color);
        return;
    }

    const int minX = std::max(0, static_cast<int>(std::floor(std::min(a.x, b.x) - halfW - 1.5f)));
    const int maxX = std::min(img.width - 1, static_cast<int>(std::ceil(std::max(a.x, b.x) + halfW + 1.5f)));
    const int minY = std::max(0, static_cast<int>(std::floor(std::min(a.y, b.y) - halfW - 1.5f)));
    const int maxY = std::min(img.height - 1, static_cast<int>(std::ceil(std::max(a.y, b.y) + halfW + 1.5f)));

    for (int y = minY; y <= maxY; ++y) {
        const float py = static_cast<float>(y) + 0.5f;
        for (int x = minX; x <= maxX; ++x) {
            const float px = static_cast<float>(x) + 0.5f;
            const float t = std::clamp(((px - a.x) * dx + (py - a.y) * dy) / lenSq, 0.0f, 1.0f);
            const float projX = a.x + dx * t;
            const float projY = a.y + dy * t;
            const float dist = std::hypot(px - projX, py - projY);
            if (dist <= halfW + 0.75f) {
                const float cov = std::clamp(halfW + 0.5f - dist, 0.0f, 1.0f);
                blendPixel(img, x, y, color, cov);
            }
        }
    }
}

void drawImageRoundedBox(Image& img, float rx, float ry, float rw, float rh, float cornerR, Color color) {
    const int minX = std::max(0, static_cast<int>(std::floor(rx)));
    const int maxX = std::min(img.width - 1, static_cast<int>(std::ceil(rx + rw)));
    const int minY = std::max(0, static_cast<int>(std::floor(ry)));
    const int maxY = std::min(img.height - 1, static_cast<int>(std::ceil(ry + rh)));

    const float ix0 = rx + cornerR;
    const float ix1 = rx + rw - cornerR;
    const float iy0 = ry + cornerR;
    const float iy1 = ry + rh - cornerR;

    for (int y = minY; y <= maxY; ++y) {
        const float py = static_cast<float>(y) + 0.5f;
        for (int x = minX; x <= maxX; ++x) {
            const float px = static_cast<float>(x) + 0.5f;
            const float cx = std::clamp(px, ix0, ix1);
            const float cy = std::clamp(py, iy0, iy1);
            const float d = std::hypot(px - cx, py - cy);
            if (d <= cornerR + 0.5f) {
                const float cov = std::clamp(cornerR + 0.5f - d, 0.0f, 1.0f);
                blendPixel(img, x, y, color, cov);
            }
        }
    }
}

void drawImageBrushedSegment(Image& img, Vector2 a, Vector2 b, float baseThickness, Color color, uint32_t seed) {
    constexpr int STEPS = 3;
    const float dx = b.x - a.x;
    const float dy = b.y - a.y;
    const float len = std::hypot(dx, dy);
    if (len < 0.01f) return;

    const float nx = -dy / len;
    const float ny = dx / len;

    Vector2 prev = a;
    for (int i = 1; i <= STEPS; ++i) {
        const float t = static_cast<float>(i) / static_cast<float>(STEPS);
        const float jitter = (i == STEPS) ? 0.0f : hashSigned(seed + static_cast<uint32_t>(i * 97u)) * 0.85f;
        const Vector2 next{
            a.x + dx * t + nx * jitter,
            a.y + dy * t + ny * jitter
        };
        const float widthVar = 0.84f + 0.30f * hashUnit(seed + static_cast<uint32_t>(i * 31u));
        drawImageSoftLine(img, prev, next, baseThickness * widthVar, color);
        prev = next;
    }
}

} // namespace

Texture2D WabiRenderer::bakeMazeTexture(
    int layoutIndex,
    const WabiPalette& pal,
    bool flash
) const {
    const Grid staticGrid = createGardenGrid(layoutIndex);
    // Power-of-two 1024x1024 canvas for full OpenGL 1.1 + GLES 2.0 compatibility;
    // the maze occupies the top-left [0..MAZE_WIDTH, 0..MAZE_HEIGHT] region.
    Image img = GenImageColor(MAZE_TEX_POT_SIZE, MAZE_TEX_POT_SIZE, pal.mazeFloor);

    // 1. Tactile washi paper grain & organic mulberry fibers
    for (uint32_t i = 0; i < 420; ++i) {
        const float fx = hashUnit(i * 19u + 7u) * static_cast<float>(MAZE_WIDTH);
        const float fy = hashUnit(i * 37u + 13u) * static_cast<float>(MAZE_HEIGHT);
        const float angle = hashUnit(i * 53u + 29u) * PI_F;
        const float len = 4.0f + hashUnit(i * 71u + 3u) * 14.0f;
        drawImageSoftLine(
            img,
            Vector2{fx, fy},
            Vector2{fx + std::cos(angle) * len, fy + std::sin(angle) * len},
            1.0f,
            pal.paperFiber
        );
    }

    for (uint32_t i = 0; i < 520; ++i) {
        const int sx = static_cast<int>(hashUnit(i * 101u + 5u) * MAZE_WIDTH);
        const int sy = static_cast<int>(hashUnit(i * 137u + 11u) * MAZE_HEIGHT);
        blendPixel(img, sx, sy, pal.paperFiber);
    }

    // 2. Subtle raked zen sand (karesansui) ripples inside exterior void bays
    for (int r = 0; r < GRID_ROWS; ++r) {
        for (int c = 0; c < GRID_COLS; ++c) {
            if (getTile(staticGrid, c, r) != TileType::Void) continue;
            const float x0 = static_cast<float>(c * TILE_SIZE);
            const float y0 = static_cast<float>(r * TILE_SIZE);
            for (int line = 0; line < 3; ++line) {
                const float ly = y0 + 5.0f + static_cast<float>(line) * 9.0f;
                const float wave = std::sin(static_cast<float>(c) * 0.9f + static_cast<float>(line)) * 1.4f;
                drawImageSoftLine(
                    img,
                    Vector2{x0, ly + wave},
                    Vector2{x0 + TILE_SIZE, ly - wave},
                    1.0f,
                    pal.sandLine
                );
            }
        }
    }

    auto isSolid = [&](int c, int r) -> bool {
        if (r < 0 || r >= GRID_ROWS || c < 0 || c >= GRID_COLS) return true;
        const TileType t = getTile(staticGrid, c, r);
        return t == TileType::Wall || t == TileType::Void;
    };

    // 3. Weathered garden stone fill inside wall tiles
    const Color stoneFill = flash ? scaleAlpha(pal.wallFlash, 0.28f) : pal.wallFill;
    for (int r = 0; r < GRID_ROWS; ++r) {
        for (int c = 0; c < GRID_COLS; ++c) {
            if (getTile(staticGrid, c, r) != TileType::Wall) continue;
            const float x = static_cast<float>(c * TILE_SIZE) + 2.0f;
            const float y = static_cast<float>(r * TILE_SIZE) + 2.0f;
            drawImageRoundedBox(img, x, y, static_cast<float>(TILE_SIZE) - 4.0f, static_cast<float>(TILE_SIZE) - 4.0f, 3.5f, stoneFill);

            const uint32_t seed = static_cast<uint32_t>(c * 313 + r * 977 + layoutIndex * 41);
            for (int k = 0; k < 2; ++k) {
                const float px = x + 3.0f + hashUnit(seed + static_cast<uint32_t>(k * 17)) * (TILE_SIZE - 10.0f);
                const float py = y + 3.0f + hashUnit(seed + static_cast<uint32_t>(k * 29)) * (TILE_SIZE - 10.0f);
                drawImageSoftDisc(img, px, py, 0.9f, pal.paperFiber);
            }
        }
    }

    // 4. Hand-brushed sumi-ink wall outlines along exposed boundaries
    const Color primaryStroke = flash ? pal.wallFlash : pal.wallInk;
    const Color softStroke = flash ? scaleAlpha(pal.kintsugiHighlight, 0.7f) : pal.wallInkSoft;
    const float inset = 4.2f;

    for (int r = 0; r < GRID_ROWS; ++r) {
        for (int c = 0; c < GRID_COLS; ++c) {
            if (getTile(staticGrid, c, r) != TileType::Wall) continue;

            const float x0 = static_cast<float>(c * TILE_SIZE);
            const float y0 = static_cast<float>(r * TILE_SIZE);
            const float x1 = x0 + TILE_SIZE;
            const float y1 = y0 + TILE_SIZE;

            const bool openN = !isSolid(c, r - 1);
            const bool openS = !isSolid(c, r + 1);
            const bool openW = !isSolid(c - 1, r);
            const bool openE = !isSolid(c + 1, r);

            const uint32_t baseSeed = static_cast<uint32_t>(c * 733 + r * 1423 + layoutIndex * 97);

            auto strokeEdge = [&](Vector2 a, Vector2 b, uint32_t s) {
                drawImageBrushedSegment(img, a, b, 2.5f, primaryStroke, s);
                drawImageBrushedSegment(
                    img,
                    Vector2{a.x + 0.6f, a.y + 0.6f},
                    Vector2{b.x + 0.6f, b.y + 0.6f},
                    1.1f,
                    softStroke,
                    s + 19u
                );
            };

            if (openN) {
                strokeEdge(Vector2{openW ? x0 + inset : x0, y0 + inset},
                           Vector2{openE ? x1 - inset : x1, y0 + inset}, baseSeed + 1u);
            }
            if (openS) {
                strokeEdge(Vector2{openW ? x0 + inset : x0, y1 - inset},
                           Vector2{openE ? x1 - inset : x1, y1 - inset}, baseSeed + 2u);
            }
            if (openW) {
                strokeEdge(Vector2{x0 + inset, openN ? y0 + inset : y0},
                           Vector2{x0 + inset, openS ? y1 - inset : y1}, baseSeed + 3u);
            }
            if (openE) {
                strokeEdge(Vector2{x1 - inset, openN ? y0 + inset : y0},
                           Vector2{x1 - inset, openS ? y1 - inset : y1}, baseSeed + 4u);
            }

            if (openN && openW) drawImageSoftDisc(img, x0 + inset, y0 + inset, 1.4f, primaryStroke);
            if (openN && openE) drawImageSoftDisc(img, x1 - inset, y0 + inset, 1.4f, primaryStroke);
            if (openS && openW) drawImageSoftDisc(img, x0 + inset, y1 - inset, 1.4f, primaryStroke);
            if (openS && openE) drawImageSoftDisc(img, x1 - inset, y1 - inset, 1.4f, primaryStroke);

            if (!openN && !openW && !isSolid(c - 1, r - 1)) drawImageSoftDisc(img, x0 + inset, y0 + inset, 1.35f, primaryStroke);
            if (!openN && !openE && !isSolid(c + 1, r - 1)) drawImageSoftDisc(img, x1 - inset, y0 + inset, 1.35f, primaryStroke);
            if (!openS && !openW && !isSolid(c - 1, r + 1)) drawImageSoftDisc(img, x0 + inset, y1 - inset, 1.35f, primaryStroke);
            if (!openS && !openE && !isSolid(c + 1, r + 1)) drawImageSoftDisc(img, x1 - inset, y1 - inset, 1.35f, primaryStroke);
        }
    }

    // 5. Sanctuary cedar/gold wooden threshold gate
    for (int r = 0; r < GRID_ROWS; ++r) {
        for (int c = 0; c < GRID_COLS; ++c) {
            if (getTile(staticGrid, c, r) != TileType::SanctuaryGate) continue;
            const float x0 = static_cast<float>(c * TILE_SIZE);
            const float yMid = static_cast<float>(r * TILE_SIZE) + TILE_SIZE * 0.5f;
            drawImageSoftLine(img, Vector2{x0 + 1.0f, yMid}, Vector2{x0 + TILE_SIZE - 1.0f, yMid}, 2.4f, pal.sanctuaryGate);
            drawImageSoftLine(img, Vector2{x0 + 2.0f, yMid - 3.0f}, Vector2{x0 + TILE_SIZE - 2.0f, yMid - 3.0f}, 1.0f, scaleAlpha(pal.sanctuaryGate, 0.45f));
        }
    }

    Texture2D tex = LoadTextureFromImage(img);
    SetTextureFilter(tex, TEXTURE_FILTER_BILINEAR);
    UnloadImage(img);
    return tex;
}

void WabiRenderer::drawPatina(
    const GameEngine& engine,
    const WabiPalette& pal,
    const Rectangle& mazeRect,
    float scale
) const {
    const float tilePx = static_cast<float>(TILE_SIZE) * scale;
    for (int r = 0; r < GRID_ROWS; ++r) {
        for (int c = 0; c < GRID_COLS; ++c) {
            const float p = engine.patina[static_cast<std::size_t>(r)][static_cast<std::size_t>(c)];
            if (p <= 0.02f) continue;
            const Vector2 center = tileToScreen(c + 0.5, r + 0.5, mazeRect, scale);
            DrawCircleV(center, tilePx * (0.28f + 0.14f * p), scaleAlpha(pal.patinaWash, p));
        }
    }
}

void WabiRenderer::drawKintsugiScars(
    const GameEngine& engine,
    const WabiPalette& pal,
    const Rectangle& mazeRect,
    float scale
) const {
    const float tilePx = static_cast<float>(TILE_SIZE) * scale;
    for (const auto& scar : engine.kintsugiScars()) {
        const float progress = std::clamp(static_cast<float>(scar.ageMs / 650.0), 0.0f, 1.0f);
        if (progress <= 0.01f) continue;

        const float x0 = mazeRect.x + static_cast<float>(scar.col) * tilePx;
        const float y0 = mazeRect.y + static_cast<float>(scar.row) * tilePx;

        // Deterministic organic jagged fracture traversing the stone block
        const Vector2 p0{
            x0 + tilePx * (0.14f + 0.20f * hashUnit(scar.seed + 1u)),
            y0 + tilePx * (0.14f + 0.22f * hashUnit(scar.seed + 2u))
        };
        const Vector2 p1{
            x0 + tilePx * (0.44f + 0.16f * hashSigned(scar.seed + 3u)),
            y0 + tilePx * (0.50f + 0.16f * hashSigned(scar.seed + 4u))
        };
        const Vector2 p2{
            x0 + tilePx * (0.68f + 0.20f * hashUnit(scar.seed + 5u)),
            y0 + tilePx * (0.68f + 0.20f * hashUnit(scar.seed + 6u))
        };
        const Vector2 branch{
            x0 + tilePx * (0.20f + 0.60f * hashUnit(scar.seed + 7u)),
            y0 + tilePx * (0.72f + 0.16f * hashUnit(scar.seed + 8u))
        };

        auto lerpVec = [](Vector2 a, Vector2 b, float t) {
            return Vector2{a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t};
        };

        const float seg1 = std::min(1.0f, progress * 2.0f);
        const float seg2 = std::clamp((progress - 0.45f) / 0.55f, 0.0f, 1.0f);
        const Vector2 cur1 = lerpVec(p0, p1, seg1);

        // Luminous warm gold lacquer seam
        DrawLineEx(p0, cur1, 2.2f * scale, pal.kintsugiGold);
        DrawLineEx(p0, cur1, 0.9f * scale, pal.kintsugiHighlight);

        if (seg2 > 0.01f) {
            const Vector2 cur2 = lerpVec(p1, p2, seg2);
            const Vector2 curB = lerpVec(p1, branch, seg2);
            DrawLineEx(p1, cur2, 2.0f * scale, pal.kintsugiGold);
            DrawLineEx(p1, cur2, 0.8f * scale, pal.kintsugiHighlight);
            DrawLineEx(p1, curB, 1.4f * scale, scaleAlpha(pal.kintsugiGold, 0.85f));
        }
    }
}

void WabiRenderer::drawCollectibles(
    const GameEngine& engine,
    const WabiPalette& pal,
    const Rectangle& mazeRect,
    float scale
) const {
    const float tilePx = static_cast<float>(TILE_SIZE) * scale;
    const float breath = 0.5f + 0.5f * std::sin(static_cast<float>(engine.clockMs()) * 0.0042f);

    for (int r = 0; r < GRID_ROWS; ++r) {
        for (int c = 0; c < GRID_COLS; ++c) {
            const TileType cell = engine.grid[static_cast<std::size_t>(r)][static_cast<std::size_t>(c)];
            if (cell == TileType::Dewdrop) {
                // Organic tiny ink-pebble with subtle size & offset imperfection
                const uint32_t seed = static_cast<uint32_t>(c * 83 + r * 251);
                const Vector2 pos = tileToScreen(
                    c + 0.5 + hashSigned(seed + 1u) * 0.04,
                    r + 0.5 + hashSigned(seed + 2u) * 0.04,
                    mazeRect,
                    scale
                );
                const float rad = tilePx * (0.095f + 0.018f * hashUnit(seed + 3u));
                DrawCircleV(pos, rad, pal.dewdrop);
            } else if (cell == TileType::EmberSeal) {
                // Breathing Kintsugi Enso Ember Seal
                const Vector2 pos = tileToScreen(c + 0.5, r + 0.5, mazeRect, scale);
                const float outerR = tilePx * (0.31f + 0.05f * breath);
                const float innerR = tilePx * (0.14f + 0.02f * breath);
                DrawCircleV(pos, outerR + 3.0f * scale, scaleAlpha(pal.emberHalo, 0.55f + 0.35f * breath));
                // Open brushed enso ring (315-degree arc)
                const float startAngle = static_cast<float>(engine.clockMs() * 0.025) + static_cast<float>(c + r) * 20.0f;
                DrawRing(pos, outerR - 2.0f * scale, outerR, startAngle, startAngle + 312.0f, 24, pal.emberCore);
                DrawCircleV(pos, innerR, pal.emberCore);
            }
        }
    }
}

void WabiRenderer::drawRipples(
    const GameEngine& engine,
    const WabiPalette& pal,
    const Rectangle& mazeRect,
    float scale
) const {
    const float tilePx = static_cast<float>(TILE_SIZE) * scale;
    for (const auto& rip : engine.ripples()) {
        const float t = std::clamp(static_cast<float>(rip.ageMs / rip.durationMs), 0.0f, 1.0f);
        const float eased = 1.0f - (1.0f - t) * (1.0f - t);
        const float radius = tilePx * static_cast<float>(rip.maxRadiusTiles) * eased;
        const float alpha = (1.0f - t) * (rip.isGold ? 0.72f : 0.42f);
        const Color col = withAlpha(rip.isGold ? pal.kintsugiGold : pal.wallInkSoft, alpha);
        const Vector2 center = tileToScreen(rip.x, rip.y, mazeRect, scale);
        DrawRing(center, std::max(0.5f, radius - 1.5f * scale), radius, 0.0f, 360.0f, 28, col);
    }
}

void WabiRenderer::drawRelicGlyph(RelicType type, Vector2 c, float r, const WabiPalette& pal) const {
    switch (type) {
        case RelicType::Chawan: {
            // Minimalist cracked tea bowl with a single kintsugi gold line
            DrawCircleSector(Vector2{c.x, c.y - r * 0.1f}, r * 0.82f, 0.0f, 180.0f, 18, pal.wallInk);
            DrawLineEx(Vector2{c.x - r * 0.82f, c.y - r * 0.1f}, Vector2{c.x + r * 0.82f, c.y - r * 0.1f}, 1.8f, pal.wallInk);
            DrawLineEx(Vector2{c.x - r * 0.36f, c.y + r * 0.72f}, Vector2{c.x + r * 0.36f, c.y + r * 0.72f}, 2.2f, pal.wallInk);
            DrawLineEx(Vector2{c.x + r * 0.12f, c.y - r * 0.08f}, Vector2{c.x - r * 0.08f, c.y + r * 0.56f}, 1.5f, pal.kintsugiGold);
            break;
        }
        case RelicType::MossStone: {
            // Two stacked Zen cairn pebbles with moss cap
            DrawEllipse(static_cast<int>(c.x), static_cast<int>(c.y + r * 0.25f), r * 0.82f, r * 0.48f, pal.wallInk);
            DrawEllipse(static_cast<int>(c.x - r * 0.06f), static_cast<int>(c.y - r * 0.30f), r * 0.48f, r * 0.32f, pal.spiritKoke);
            break;
        }
        case RelicType::MapleLeaf: {
            // Minimalist autumn momiji vermilion diamond star
            DrawPoly(c, 5, r * 0.85f, -18.0f, pal.spiritAka);
            DrawLineEx(Vector2{c.x, c.y + r * 0.2f}, Vector2{c.x, c.y + r * 0.95f}, 1.6f, pal.wallInk);
            break;
        }
        case RelicType::Flute: {
            // Diagonal bamboo shakuhachi with finger holes
            const Vector2 a{c.x - r * 0.65f, c.y + r * 0.65f};
            const Vector2 b{c.x + r * 0.65f, c.y - r * 0.65f};
            DrawLineEx(a, b, r * 0.36f, pal.spiritKoke);
            DrawCircleV(Vector2{c.x - r * 0.2f, c.y + r * 0.2f}, r * 0.11f, pal.paperBg);
            DrawCircleV(Vector2{c.x + r * 0.12f, c.y - r * 0.12f}, r * 0.11f, pal.paperBg);
            break;
        }
        case RelicType::ClayBell: {
            // Furin ceramic wind chime
            DrawCircleSector(Vector2{c.x, c.y - r * 0.05f}, r * 0.68f, 180.0f, 360.0f, 18, pal.spiritAi);
            DrawRectangle(static_cast<int>(c.x - r * 0.15f), static_cast<int>(c.y + r * 0.05f),
                          static_cast<int>(r * 0.30f), static_cast<int>(r * 0.78f), pal.kintsugiGold);
            break;
        }
        case RelicType::GoldSeal: {
            // Square hanko kintsugi seal
            DrawRectangleRounded(Rectangle{c.x - r * 0.68f, c.y - r * 0.68f, r * 1.36f, r * 1.36f}, 0.2f, 4, pal.sealRed);
            DrawRectangleRoundedLinesEx(Rectangle{c.x - r * 0.44f, c.y - r * 0.44f, r * 0.88f, r * 0.88f}, 0.15f, 4, 1.5f, pal.kintsugiHighlight);
            break;
        }
    }
}

void WabiRenderer::drawRelic(
    const ActiveRelic& relic,
    const WabiPalette& pal,
    const Rectangle& mazeRect,
    float scale,
    double clockMs
) const {
    const float tilePx = static_cast<float>(TILE_SIZE) * scale;
    const float bob = std::sin(static_cast<float>(clockMs) * 0.005f) * 2.0f * scale;
    const Vector2 center = tileToScreen(relic.col + 0.5, relic.row + 0.5, mazeRect, scale);
    const Vector2 drawPos{center.x, center.y + bob};

    // Subtle fading ring showing remaining time
    const float frac = std::clamp(static_cast<float>(relic.remainingMs / RELIC_DURATION_MS), 0.0f, 1.0f);
    DrawRing(drawPos, tilePx * 0.48f, tilePx * 0.54f, -90.0f, -90.0f + 360.0f * frac, 28, scaleAlpha(pal.kintsugiGold, 0.65f));
    drawRelicGlyph(relic.type, drawPos, tilePx * 0.38f, pal);
}

void WabiRenderer::drawTraveler(
    const GameEngine& engine,
    const WabiPalette& pal,
    const Rectangle& mazeRect,
    float scale
) const {
    const auto& traveler = engine.traveler;
    const float tilePx = static_cast<float>(TILE_SIZE) * scale;

    // 1. Dissolving impermanent ink trail
    for (const auto& mark : traveler.trail) {
        const float t = std::clamp(static_cast<float>(mark.ageMs / mark.maxAgeMs), 0.0f, 1.0f);
        const float alpha = (1.0f - t) * (1.0f - t) * 0.42f;
        const float rad = tilePx * (0.20f * (1.0f - t * 0.55f));
        const Vector2 pos = tileToScreen(mark.x, mark.y, mazeRect, scale);
        DrawCircleV(pos, rad, withAlpha(pal.travelerTrail, alpha));
    }

    const Vector2 center = tileToScreen(traveler.x, traveler.y, mazeRect, scale);
    const float baseR = tilePx * 0.40f;

    // 2. Ceramic Kintsugi shatter animation on damage
    if (engine.gameState() == GameState::Shattered && traveler.shatterProgress > 0.0) {
        const float p = static_cast<float>(traveler.shatterProgress);
        const float fade = 1.0f - p;
        for (int i = 0; i < 6; ++i) {
            const float angle = (static_cast<float>(i) / 6.0f) * (2.0f * PI_F) + 0.35f;
            const float spread = tilePx * (0.20f + p * 0.95f);
            const Vector2 shardPos{
                center.x + std::cos(angle) * spread,
                center.y + std::sin(angle) * spread
            };
            DrawPoly(shardPos, 3, baseR * 0.46f * (1.0f - p * 0.5f), angle * 57.3f + p * 90.0f, withAlpha(pal.travelerBody, fade));
            DrawCircleV(shardPos, 1.6f * scale, withAlpha(pal.kintsugiGold, fade));
        }
        return;
    }

    // 3. Soft Stillness golden aura when active
    if (engine.stillnessTimerMs() > 0.0) {
        const float pulse = 0.5f + 0.5f * std::sin(static_cast<float>(engine.clockMs()) * 0.008f);
        DrawCircleV(center, baseR * (1.65f + 0.25f * pulse), scaleAlpha(pal.emberHalo, 0.75f));
    }

    // 4. Minimalist brushed-ink circle with warm golden lantern core & open directional enso notch
    const float breath = 1.0f + 0.04f * std::sin(static_cast<float>(traveler.breathPhase) * 6.28318f);
    const float r = baseR * breath;

    float facingDeg = 180.0f;
    switch (traveler.facingDir) {
        case Direction::Right: facingDeg = 0.0f; break;
        case Direction::Down:  facingDeg = 90.0f; break;
        case Direction::Left:  facingDeg = 180.0f; break;
        case Direction::Up:    facingDeg = 270.0f; break;
        default: break;
    }

    // Main stone body
    DrawCircleV(center, r, pal.travelerBody);
    // Warm golden inner lantern dot offset slightly toward heading
    const float radAngle = facingDeg * (PI_F / 180.0f);
    const Vector2 corePos{
        center.x + std::cos(radAngle) * (r * 0.24f),
        center.y + std::sin(radAngle) * (r * 0.24f)
    };
    DrawCircleV(corePos, r * 0.36f, pal.travelerInner);
    // Subtle outer calligraphic ring
    DrawRing(center, r + 1.2f * scale, r + 2.4f * scale, facingDeg + 26.0f, facingDeg + 334.0f, 24, scaleAlpha(pal.kintsugiGold, 0.75f));
}

void WabiRenderer::drawSpirits(
    const GameEngine& engine,
    const WabiPalette& pal,
    const Rectangle& mazeRect,
    float scale
) const {
    const float tilePx = static_cast<float>(TILE_SIZE) * scale;
    const float baseR = tilePx * 0.40f;
    const bool stillnessFlash = engine.isStillnessFlashing();

    for (const auto& spirit : engine.spirits) {
        if (engine.capturedSpiritId().has_value() && *engine.capturedSpiritId() == spirit.id) {
            continue;
        }

        const Vector2 center = tileToScreen(spirit.x, spirit.y, mazeRect, scale);
        const float floatY = std::sin(static_cast<float>(spirit.animPhase) * 6.28318f) * 1.4f * scale;
        const Vector2 pos{center.x, center.y + floatY};

        const DirVec lookVec = directionVector(spirit.dir);
        const float eyeShiftX = static_cast<float>(lookVec.dx) * (baseR * 0.22f);
        const float eyeShiftY = static_cast<float>(lookVec.dy) * (baseR * 0.22f);

        // Returning spirit: quiet drifting wisp + minimalist eyes
        if (spirit.mode == SpiritMode::Returning) {
            DrawCircleV(pos, baseR * 0.55f, scaleAlpha(pal.stillnessRing, 0.25f));
            DrawCircleV(Vector2{pos.x - baseR * 0.26f + eyeShiftX, pos.y + eyeShiftY}, baseR * 0.14f, pal.inkPrimary);
            DrawCircleV(Vector2{pos.x + baseR * 0.26f + eyeShiftX, pos.y + eyeShiftY}, baseR * 0.14f, pal.inkPrimary);
            continue;
        }

        const bool inStillness = (spirit.mode == SpiritMode::Stillness);
        const Color bodyColor = inStillness
            ? (stillnessFlash ? pal.stillnessFlash : pal.stillnessBody)
            : spiritColor(pal, spirit.id);

        // Flowing minimalist ink-drop / lantern silhouette: rounded dome + soft tapering base
        DrawCircleV(Vector2{pos.x, pos.y - baseR * 0.10f}, baseR * 0.88f, bodyColor);
        DrawRectangleRounded(
            Rectangle{pos.x - baseR * 0.88f, pos.y - baseR * 0.10f, baseR * 1.76f, baseR * 0.92f},
            0.35f,
            6,
            bodyColor
        );

        // Soft organic ink hem scallops (3 tiny brushed wisps at the base)
        for (int s = -1; s <= 1; ++s) {
            const float sway = std::sin(static_cast<float>(spirit.animPhase) * 6.28318f + static_cast<float>(s) * 1.2f) * 1.4f * scale;
            DrawCircleV(
                Vector2{pos.x + static_cast<float>(s) * baseR * 0.54f, pos.y + baseR * 0.78f + sway},
                baseR * 0.30f,
                bodyColor
            );
        }

        if (inStillness) {
            // Delicate golden seal ring & peaceful closed-eye arcs
            DrawRing(pos, baseR * 1.02f, baseR * 1.14f, 0.0f, 360.0f, 22, pal.stillnessRing);
            DrawLineEx(
                Vector2{pos.x - baseR * 0.42f, pos.y - baseR * 0.12f},
                Vector2{pos.x - baseR * 0.14f, pos.y - baseR * 0.12f},
                1.6f * scale,
                pal.paperBg
            );
            DrawLineEx(
                Vector2{pos.x + baseR * 0.14f, pos.y - baseR * 0.12f},
                Vector2{pos.x + baseR * 0.42f, pos.y - baseR * 0.12f},
                1.6f * scale,
                pal.paperBg
            );
        } else {
            // Quiet minimalist paper-white sclera + dark ink pupils tracking direction
            const Vector2 leftEye{pos.x - baseR * 0.30f, pos.y - baseR * 0.16f};
            const Vector2 rightEye{pos.x + baseR * 0.30f, pos.y - baseR * 0.16f};
            DrawCircleV(leftEye, baseR * 0.23f, pal.paperBg);
            DrawCircleV(rightEye, baseR * 0.23f, pal.paperBg);
            DrawCircleV(Vector2{leftEye.x + eyeShiftX * 0.55f, leftEye.y + eyeShiftY * 0.55f}, baseR * 0.11f, pal.wallInk);
            DrawCircleV(Vector2{rightEye.x + eyeShiftX * 0.55f, rightEye.y + eyeShiftY * 0.55f}, baseR * 0.11f, pal.wallInk);
        }
    }
}

void WabiRenderer::drawFloatingScores(
    const GameEngine& engine,
    const WabiPalette& pal,
    const Rectangle& mazeRect,
    float scale
) const {
    const int fontSize = std::max(14, static_cast<int>(std::round(16.0f * scale)));
    for (const auto& item : engine.floatingScores()) {
        const float progress = 1.0f - static_cast<float>(item.remainingMs / item.maxMs);
        const float alpha = std::clamp(1.0f - progress * 0.85f, 0.0f, 1.0f);
        const Vector2 pos = tileToScreen(item.x, item.y - progress * 0.75, mazeRect, scale);
        const Color col = withAlpha(item.isRelic ? pal.sealRed : pal.kintsugiGold, alpha);
        drawCenteredText(item.text.c_str(), pos.x, pos.y - fontSize * 0.5f, fontSize, col);
    }
}

void WabiRenderer::drawHud(
    const GameEngine& engine,
    const WabiPalette& pal,
    int screenW,
    int screenH,
    UiHitTargets& ui
) const {
    const float pad = std::max(16.0f, static_cast<float>(std::min(screenW, screenH)) * 0.025f);
    const float topBarY = pad;
    const bool compact = (screenW < 540);
    const int labelSz = compact ? 11 : 12;
    const int valueSz = compact ? 20 : 24;

    // Quiet Ma Header: Score (left), Garden Name (center), Best (right)
    const float leftX = ui.mazeRect.x;
    const float rightX = ui.mazeRect.x + ui.mazeRect.width;
    const float centerX = ui.mazeRect.x + ui.mazeRect.width * 0.5f;

    // Fade HUD subtly during active movement for pure focus (Ma)
    const float hudCalm = (engine.gameState() == GameState::Playing && engine.traveler.isMoving) ? 0.82f : 1.0f;
    const Color pri = scaleAlpha(pal.inkPrimary, hudCalm);
    const Color sec = scaleAlpha(pal.inkSecondary, hudCalm);
    const Color mut = scaleAlpha(pal.inkMuted, hudCalm);

    // Score
    DrawText("SCORE", static_cast<int>(leftX), static_cast<int>(topBarY), labelSz, sec);
    const std::string scoreStr = std::to_string(engine.score());
    DrawText(scoreStr.c_str(), static_cast<int>(leftX), static_cast<int>(topBarY + labelSz + 4), valueSz, pri);

    // Center: Garden ordinal & serene title
    char gardenTitle[64];
    std::snprintf(gardenTitle, sizeof(gardenTitle), "GARDEN %02d  ·  %s",
                  engine.garden(), engine.gardenConfig().layoutName);
    drawCenteredText(gardenTitle, centerX, topBarY + 2, labelSz, sec);

    // Subtle thin progress hairline showing dewdrops cleared
    const float barW = std::min(180.0f, ui.mazeRect.width * 0.42f);
    const float barX = centerX - barW * 0.5f;
    const float barY = topBarY + labelSz + 14.0f;
    const float clearedFrac = (engine.totalCollectibles() > 0)
        ? 1.0f - static_cast<float>(engine.collectiblesRemaining()) / static_cast<float>(engine.totalCollectibles())
        : 0.0f;
    DrawLineEx(Vector2{barX, barY}, Vector2{barX + barW, barY}, 1.5f, scaleAlpha(mut, 0.55f));
    DrawLineEx(Vector2{barX, barY}, Vector2{barX + barW * clearedFrac, barY}, 2.2f, pal.kintsugiGold);

    // High Score
    const int bestLabelW = MeasureText("BEST", labelSz);
    DrawText("BEST", static_cast<int>(rightX - bestLabelW), static_cast<int>(topBarY), labelSz, sec);
    const std::string bestStr = std::to_string(engine.highScore());
    const int bestValW = MeasureText(bestStr.c_str(), valueSz);
    DrawText(bestStr.c_str(), static_cast<int>(rightX - bestValW), static_cast<int>(topBarY + labelSz + 4), valueSz, pri);

    // Subtle hairline separator beneath header
    const float headerRuleY = ui.mazeRect.y - 10.0f;
    DrawLineEx(Vector2{leftX, headerRuleY}, Vector2{rightX, headerRuleY}, 1.0f, scaleAlpha(mut, 0.45f));

    // Quiet Footer beneath maze: Lanterns (lives) left, Seasonal Relics center, Minimal pill controls right
    const float footerY = ui.mazeRect.y + ui.mazeRect.height + 12.0f;
    DrawLineEx(Vector2{leftX, footerY - 6.0f}, Vector2{rightX, footerY - 6.0f}, 1.0f, scaleAlpha(mut, 0.45f));

    // Lanterns (Lives)
    const int shownLives = std::min(engine.lives(), MAX_DISPLAY_LIVES);
    for (int i = 0; i < shownLives; ++i) {
        const Vector2 lp{leftX + 10.0f + static_cast<float>(i) * 20.0f, footerY + 12.0f};
        DrawCircleV(lp, 6.2f, pal.travelerBody);
        DrawCircleV(lp, 2.5f, pal.kintsugiGold);
    }

    // Collected Seasonal Relics
    const auto& relics = engine.collectedRelics();
    for (std::size_t i = 0; i < relics.size(); ++i) {
        const Vector2 rp{
            leftX + 126.0f + static_cast<float>(i) * 22.0f,
            footerY + 12.0f
        };
        if (rp.x < rightX - 210.0f) {
            drawRelicGlyph(relics[i], rp, 8.0f, pal);
        }
    }

    // Minimalist pill buttons (Pause, Theme, Mute, Restart)
    const float btnH = 24.0f;
    const float gap = 6.0f;
    const int btnFont = 11;
    const char* themeLabel = (engine.theme() == ThemeMode::WashiLight) ? "WASHI" : "SUMI";
    const char* muteLabel = engine.isMuted() ? "MUTED" : "SOUND";
    const char* pauseLabel = (engine.gameState() == GameState::Paused) ? "RESUME" : "PAUSE";

    const float wRestart = 52.0f;
    const float wMute = 52.0f;
    const float wTheme = 52.0f;
    const float wPause = 56.0f;

    float curX = rightX;
    curX -= wRestart;
    ui.btnRestart = Rectangle{curX, footerY, wRestart, btnH};
    curX -= (gap + wMute);
    ui.btnMute = Rectangle{curX, footerY, wMute, btnH};
    curX -= (gap + wTheme);
    ui.btnTheme = Rectangle{curX, footerY, wTheme, btnH};
    curX -= (gap + wPause);
    ui.btnPause = Rectangle{curX, footerY, wPause, btnH};

    drawPillButton(ui.btnPause, pauseLabel, btnFont, sec, mut, engine.gameState() == GameState::Paused);
    drawPillButton(ui.btnTheme, themeLabel, btnFont, sec, mut, false);
    drawPillButton(ui.btnMute, muteLabel, btnFont, sec, mut, engine.isMuted());
    drawPillButton(ui.btnRestart, "RESET", btnFont, sec, mut, false);
}

void WabiRenderer::drawMinimalTouchRing(
    const GameEngine& engine,
    const WabiPalette& pal,
    UiHitTargets& ui
) const {
    if (!ui.dpadVisible) return;
    const Vector2 c{ui.dpadCenter.x, ui.dpadCenter.y};
    const float r = ui.dpadRadius;

    // Minimalist open enso compass ring
    DrawRing(c, r - 1.5f, r, 12.0f, 348.0f, 36, scaleAlpha(pal.inkMuted, 0.55f));
    DrawCircleV(c, r * 0.14f, scaleAlpha(pal.kintsugiGold, 0.65f));

    auto drawDot = [&](Direction d, float dx, float dy) {
        const bool active = (engine.traveler.queuedDir == d);
        const Vector2 p{c.x + dx * r * 0.64f, c.y + dy * r * 0.64f};
        DrawCircleV(p, active ? 6.5f : 4.2f, active ? pal.kintsugiGold : scaleAlpha(pal.inkSecondary, 0.55f));
    };
    drawDot(Direction::Up, 0.0f, -1.0f);
    drawDot(Direction::Down, 0.0f, 1.0f);
    drawDot(Direction::Left, -1.0f, 0.0f);
    drawDot(Direction::Right, 1.0f, 0.0f);
}

void WabiRenderer::drawOverlay(
    const GameEngine& engine,
    const WabiPalette& pal,
    const Rectangle& mazeRect,
    float scale
) const {
    const GameState state = engine.gameState();
    const float cx = mazeRect.x + mazeRect.width * 0.5f;
    const float cy = mazeRect.y + mazeRect.height * 0.5f;

    if (state == GameState::Ready) {
        const Rectangle card{cx - 125.0f * scale, cy - 34.0f * scale, 250.0f * scale, 68.0f * scale};
        DrawRectangleRounded(card, 0.16f, 8, pal.overlayWash);
        DrawRectangleRoundedLinesEx(card, 0.16f, 8, 1.0f, scaleAlpha(pal.kintsugiGold, 0.8f));
        const char* heading = engine.isInitialStart() ? "BEGIN THE PATH" : "BREATHE";
        drawCenteredText(heading, cx, card.y + 14.0f * scale, std::max(15, static_cast<int>(18 * scale)), pal.inkPrimary);
        drawCenteredText(engine.gardenConfig().layoutName, cx, card.y + 40.0f * scale, std::max(11, static_cast<int>(12 * scale)), pal.inkSecondary);
        return;
    }

    if (state == GameState::GardenClear) {
        const Rectangle card{cx - 132.0f * scale, cy - 32.0f * scale, 264.0f * scale, 64.0f * scale};
        DrawRectangleRounded(card, 0.16f, 8, pal.overlayWash);
        DrawRectangleRoundedLinesEx(card, 0.16f, 8, 1.2f, pal.kintsugiGold);
        drawCenteredText("GARDEN COMPLETE", cx, card.y + 14.0f * scale, std::max(15, static_cast<int>(18 * scale)), pal.inkPrimary);
        drawCenteredText("GOLD MENDS THE STONE", cx, card.y + 40.0f * scale, std::max(10, static_cast<int>(11 * scale)), pal.kintsugiGold);
        return;
    }

    if (state != GameState::Attract && state != GameState::Paused && state != GameState::GameOver) {
        return;
    }

    // Soft translucent washi veil over the maze
    DrawRectangleRec(mazeRect, pal.overlayWash);

    const float cardW = std::min(mazeRect.width * 0.84f, 390.0f);
    const float cardH = (state == GameState::Attract) ? 316.0f : 210.0f;
    const Rectangle card{cx - cardW * 0.5f, cy - cardH * 0.5f, cardW, cardH};

    DrawRectangleRounded(card, 0.08f, 8, pal.paperBg);
    DrawRectangleRoundedLinesEx(card, 0.08f, 8, 1.2f, scaleAlpha(pal.inkMuted, 0.75f));

    // Traditional minimalist crimson hanko square stamp in upper-right of the card
    const Rectangle seal{card.x + card.width - 34.0f, card.y + 18.0f, 16.0f, 16.0f};
    DrawRectangleRounded(seal, 0.18f, 4, pal.sealRed);
    DrawRectangleLinesEx(Rectangle{seal.x + 3.0f, seal.y + 3.0f, 10.0f, 10.0f}, 1.0f, pal.paperBg);

    if (state == GameState::Attract) {
        drawCenteredText(APP_TITLE, cx, card.y + 36.0f, 22, pal.inkPrimary);
        drawCenteredText(APP_SUBTITLE, cx, card.y + 66.0f, 11, pal.inkSecondary);
        DrawLineEx(Vector2{cx - 72.0f, card.y + 92.0f}, Vector2{cx + 72.0f, card.y + 92.0f}, 1.2f, pal.kintsugiGold);

        // Four quiet spirit swatches
        const float startY = card.y + 112.0f;
        for (int i = 0; i < 4; ++i) {
            const SpiritId sid = static_cast<SpiritId>(i);
            const float rowY = startY + static_cast<float>(i) * 26.0f;
            DrawCircleV(Vector2{card.x + 54.0f, rowY + 6.0f}, 5.5f, spiritColor(pal, sid));
            DrawText(SPIRIT_NAMES[static_cast<std::size_t>(i)], static_cast<int>(card.x + 72.0f), static_cast<int>(rowY), 13, pal.inkPrimary);
            DrawText(SPIRIT_ROLES[static_cast<std::size_t>(i)], static_cast<int>(card.x + 150.0f), static_cast<int>(rowY + 1), 12, pal.inkSecondary);
        }

        drawCenteredText("ENTER / SPACE / TAP TO WALK", cx, card.y + 236.0f, 13, pal.inkPrimary);
        drawCenteredText("ARROWS · WASD · SWIPE   |   T: THEME   M: MUTE", cx, card.y + 266.0f, 10, pal.inkSecondary);
        drawCenteredText("DAMAGE LEAVES KINTSUGI GOLD IN THE STONE", cx, card.y + 286.0f, 10, pal.kintsugiGold);
    } else if (state == GameState::Paused) {
        drawCenteredText("STILLNESS", cx, card.y + 42.0f, 24, pal.inkPrimary);
        DrawLineEx(Vector2{cx - 48.0f, card.y + 78.0f}, Vector2{cx + 48.0f, card.y + 78.0f}, 1.2f, pal.kintsugiGold);
        drawCenteredText("P / ESC / TAP TO RESUME", cx, card.y + 106.0f, 13, pal.inkPrimary);
        drawCenteredText("R: RESTART   ·   T: WASHI / SUMI   ·   Q: TITLE", cx, card.y + 144.0f, 11, pal.inkSecondary);
    } else if (state == GameState::GameOver) {
        drawCenteredText("PATH COMPLETE", cx, card.y + 34.0f, 22, pal.inkPrimary);
        DrawLineEx(Vector2{cx - 54.0f, card.y + 68.0f}, Vector2{cx + 54.0f, card.y + 68.0f}, 1.2f, pal.kintsugiGold);

        char summary[96];
        std::snprintf(summary, sizeof(summary), "SCORE %d   ·   BEST %d", engine.score(), engine.highScore());
        drawCenteredText(summary, cx, card.y + 92.0f, 15, pal.inkPrimary);

        char scarsInfo[96];
        std::snprintf(scarsInfo, sizeof(scarsInfo), "GARDEN %d   ·   %zu KINTSUGI SEAMS",
                      engine.garden(), engine.kintsugiScars().size());
        drawCenteredText(scarsInfo, cx, card.y + 122.0f, 12, pal.kintsugiGold);

        drawCenteredText("ENTER / SPACE / TAP TO WALK AGAIN", cx, card.y + 162.0f, 12, pal.inkSecondary);
    }
}

UiHitTargets WabiRenderer::render(const GameEngine& engine, int screenWidth, int screenHeight) {
    UiHitTargets ui{};
    const WabiPalette pal = getWabiPalette(engine.theme());

    const bool portrait = (screenHeight > screenWidth * 1.15f);
    const float headerReserve = 66.0f;
    const float footerReserve = 46.0f;
    const float dpadReserve = (portrait && engine.showTouchPad()) ? 128.0f : 0.0f;
    const float sidePad = std::max(18.0f, static_cast<float>(screenWidth) * 0.04f);

    const float availW = std::max(160.0f, static_cast<float>(screenWidth) - sidePad * 2.0f);
    const float availH = std::max(160.0f, static_cast<float>(screenHeight) - headerReserve - footerReserve - dpadReserve - 16.0f);

    const float scaleX = availW / static_cast<float>(MAZE_WIDTH);
    const float scaleY = availH / static_cast<float>(MAZE_HEIGHT);
    const float scale = std::min(scaleX, scaleY);

    const float drawW = static_cast<float>(MAZE_WIDTH) * scale;
    const float drawH = static_cast<float>(MAZE_HEIGHT) * scale;
    const float mazeX = (static_cast<float>(screenWidth) - drawW) * 0.5f;
    const float mazeY = headerReserve + (availH - drawH) * 0.5f;

    ui.mazeRect = Rectangle{mazeX, mazeY, drawW, drawH};
    if (dpadReserve > 0.0f) {
        ui.dpadVisible = true;
        ui.dpadRadius = 48.0f;
        ui.dpadCenter = Rectangle{
            static_cast<float>(screenWidth) * 0.5f,
            mazeY + drawH + footerReserve + dpadReserve * 0.48f,
            0.0f,
            0.0f
        };
    }

    CachedMaze& cached = getOrCreateMaze(engine.gardenConfig().layoutIndex, engine.theme());
    const Texture2D& mazeTex = engine.isGardenFlashing() ? cached.flash : cached.normal;

    BeginDrawing();
    ClearBackground(pal.paperBg);

    // Subtle outer margin framing around the garden courtyard
    const Rectangle frameRect{mazeX - 4.0f, mazeY - 4.0f, drawW + 8.0f, drawH + 8.0f};
    DrawRectangleLinesEx(frameRect, 1.0f, scaleAlpha(pal.inkMuted, 0.45f));

    // Draw cached CPU-baked washi paper & brushed stone maze (works on GL 1.1, GL 3.3, and GLES 2.0)
    DrawTexturePro(
        mazeTex,
        Rectangle{0.0f, 0.0f, static_cast<float>(MAZE_WIDTH), static_cast<float>(MAZE_HEIGHT)},
        ui.mazeRect,
        Vector2{0.0f, 0.0f},
        0.0f,
        WHITE
    );

    // Layered Wabi-Sabi dynamic elements
    drawPatina(engine, pal, ui.mazeRect, scale);
    drawKintsugiScars(engine, pal, ui.mazeRect, scale);
    drawCollectibles(engine, pal, ui.mazeRect, scale);
    drawRipples(engine, pal, ui.mazeRect, scale);

    if (engine.activeRelic().has_value()) {
        drawRelic(*engine.activeRelic(), pal, ui.mazeRect, scale, engine.clockMs());
    }

    drawTraveler(engine, pal, ui.mazeRect, scale);
    drawSpirits(engine, pal, ui.mazeRect, scale);
    drawFloatingScores(engine, pal, ui.mazeRect, scale);

    drawHud(engine, pal, screenWidth, screenHeight, ui);
    drawMinimalTouchRing(engine, pal, ui);
    drawOverlay(engine, pal, ui.mazeRect, scale);

    EndDrawing();
    return ui;
}

} // namespace kintsugi
