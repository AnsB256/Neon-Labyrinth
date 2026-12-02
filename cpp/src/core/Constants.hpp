#pragma once

#include "Types.hpp"

#include <algorithm>
#include <array>
#include <cmath>

namespace kintsugi {

inline constexpr const char* APP_TITLE = "KINTSUGI LABYRINTH";
inline constexpr const char* APP_SUBTITLE = "WABI-SABI  ·  QUIET PATH";

inline constexpr int GRID_COLS = 21;
inline constexpr int GRID_ROWS = 23;
inline constexpr int TILE_SIZE = 28; // Crisp high-DPI logical tile size

inline constexpr int MAZE_WIDTH = GRID_COLS * TILE_SIZE;  // 588
inline constexpr int MAZE_HEIGHT = GRID_ROWS * TILE_SIZE; // 644

inline constexpr double FIXED_DT_MS = 1000.0 / 60.0;
inline constexpr double MAX_FRAME_DT_MS = 100.0;

inline constexpr double BASE_SPEED_TILES_PER_SEC = 7.4;
inline constexpr double RETURN_SPEED_RATIO = 1.9;
inline constexpr double SANCTUARY_SPEED_RATIO = 0.45;

inline constexpr int SCORE_DEWDROP = 15;
inline constexpr int SCORE_EMBER_SEAL = 75;
inline constexpr std::array<int, 4> SPIRIT_COMBO_SCORES = {250, 500, 1000, 2000};
inline constexpr int BONUS_LANTERN_SCORE = 15000;
inline constexpr int INITIAL_LIVES = 3;
inline constexpr int MAX_DISPLAY_LIVES = 5;

inline constexpr std::array<double, 2> RELIC_SPAWN_PROGRESS = {0.35, 0.72};
inline constexpr double RELIC_DURATION_MS = 10000.0;

inline constexpr TileCoord PLAYER_START_TILE{10, 17};
inline constexpr TileCoord RELIC_SPAWN_TILE{10, 12};
inline constexpr TileCoord SANCTUARY_EXIT_TILE{10, 8};
inline constexpr TileCoord SANCTUARY_CENTER_TILE{10, 10};

inline constexpr int WARP_ROW = 10;
inline constexpr int WARP_LEFT_MAX_COL = 3;
inline constexpr int WARP_RIGHT_MIN_COL = 17;

inline constexpr double READY_FIRST_MS = 2200.0;
inline constexpr double READY_RETRY_MS = 1500.0;
inline constexpr double CAPTURE_FREEZE_MS = 600.0;
inline constexpr double SHATTER_PAUSE_MS = 420.0;
inline constexpr double SHATTER_ANIM_MS = 1150.0;
inline constexpr double GARDEN_CLEAR_PAUSE_MS = 850.0;
inline constexpr double GARDEN_CLEAR_FLASH_MS = 1500.0;
inline constexpr double FLOATING_SCORE_MS = 950.0;

inline constexpr std::array<TileCoord, 4> SPIRIT_START_TILES = {{
    {10, 8},  // Aka
    {10, 10}, // Ai
    {9, 10},  // Odo
    {11, 10}  // Koke
}};

inline constexpr std::array<TileCoord, 4> PATROL_ANCHORS = {{
    {19, 1},  // Aka — NE corner
    {1, 1},   // Ai  — NW corner
    {19, 21}, // Odo — SE corner
    {1, 21}   // Koke — SW corner
}};

inline constexpr std::array<Direction, 4> DIRECTION_PRIORITY = {
    Direction::Up,
    Direction::Right,
    Direction::Down,
    Direction::Left
};

inline constexpr std::array<const char*, 3> GARDEN_LAYOUT_NAMES = {
    "STONE GARDEN",
    "MOSS COURTYARD",
    "BAMBOO CLOISTER"
};

inline constexpr std::array<const char*, 4> SPIRIT_NAMES = {
    "AKA",
    "AI",
    "ODO",
    "KOKE"
};

inline constexpr std::array<const char*, 4> SPIRIT_ROLES = {
    "DIRECT",
    "FLANKER",
    "PINCHER",
    "GUARDIAN"
};

inline constexpr std::array<RelicSpec, 6> RELICS = {{
    {RelicType::Chawan,    150,  "CHAWAN CUP"},
    {RelicType::MossStone, 350,  "MOSS STONE"},
    {RelicType::MapleLeaf, 600,  "MAPLE LEAF"},
    {RelicType::Flute,     1000, "BAMBOO FLUTE"},
    {RelicType::ClayBell,  1800, "CLAY BELL"},
    {RelicType::GoldSeal,  3000, "GOLD SEAL"}
}};

struct DirVec {
    int dx;
    int dy;
};

inline constexpr DirVec directionVector(Direction dir) {
    switch (dir) {
        case Direction::Up:    return {0, -1};
        case Direction::Left:  return {-1, 0};
        case Direction::Down:  return {0, 1};
        case Direction::Right: return {1, 0};
        case Direction::None:
        default:               return {0, 0};
    }
}

inline constexpr Direction oppositeDirection(Direction dir) {
    switch (dir) {
        case Direction::Up:    return Direction::Down;
        case Direction::Down:  return Direction::Up;
        case Direction::Left:  return Direction::Right;
        case Direction::Right: return Direction::Left;
        case Direction::None:
        default:               return Direction::None;
    }
}

inline constexpr bool isHorizontal(Direction dir) {
    return dir == Direction::Left || dir == Direction::Right;
}

inline constexpr std::size_t spiritIndex(SpiritId id) {
    return static_cast<std::size_t>(id);
}

inline RelicSpec getRelicForGarden(int garden) {
    int idx = std::clamp(garden - 1, 0, static_cast<int>(RELICS.size()) - 1);
    return RELICS[static_cast<std::size_t>(idx)];
}

inline GardenConfig getGardenConfig(int garden) {
    const int safeGarden = std::max(1, garden);
    const int layoutIndex = (safeGarden - 1) % static_cast<int>(GARDEN_LAYOUT_NAMES.size());
    const char* layoutName = GARDEN_LAYOUT_NAMES[static_cast<std::size_t>(layoutIndex)];
    const RelicSpec relic = getRelicForGarden(safeGarden);

    GardenConfig cfg{};
    cfg.garden = safeGarden;
    cfg.layoutIndex = layoutIndex;
    cfg.layoutName = layoutName;
    cfg.relic = relic;

    if (safeGarden == 1) {
        cfg.playerSpeed = 0.84;
        cfg.playerStillnessSpeed = 0.94;
        cfg.spiritSpeed = 0.74;
        cfg.spiritWarpSpeed = 0.44;
        cfg.spiritStillnessSpeed = 0.52;
        cfg.alert1Remaining = 24;
        cfg.alert1Speed = 0.80;
        cfg.alert2Remaining = 10;
        cfg.alert2Speed = 0.86;
        cfg.stillnessDurationMs = 6500.0;
        cfg.stillnessFlashes = 5;
        cfg.waveSchedule = {
            {SpiritMode::Patrol, 6500.0, false},
            {SpiritMode::Pursue, 18000.0, false},
            {SpiritMode::Patrol, 6000.0, false},
            {SpiritMode::Pursue, 20000.0, false},
            {SpiritMode::Patrol, 4500.0, false},
            {SpiritMode::Pursue, 0.0, true},
        };
        cfg.releaseLimitOdo = 18;
        cfg.releaseLimitKoke = 40;
        cfg.inactivityLaunchMs = 4000.0;
        return cfg;
    }

    if (safeGarden <= 4) {
        const double stillnessSec = std::max(3.0, 6.0 - safeGarden * 0.75);
        cfg.playerSpeed = 0.92;
        cfg.playerStillnessSpeed = 0.98;
        cfg.spiritSpeed = 0.84;
        cfg.spiritWarpSpeed = 0.48;
        cfg.spiritStillnessSpeed = 0.56;
        cfg.alert1Remaining = 30;
        cfg.alert1Speed = 0.90;
        cfg.alert2Remaining = 14;
        cfg.alert2Speed = 0.95;
        cfg.stillnessDurationMs = std::round(stillnessSec * 1000.0);
        cfg.stillnessFlashes = 5;
        cfg.waveSchedule = {
            {SpiritMode::Patrol, 5500.0, false},
            {SpiritMode::Pursue, 20000.0, false},
            {SpiritMode::Patrol, 5000.0, false},
            {SpiritMode::Pursue, 24000.0, false},
            {SpiritMode::Patrol, 3500.0, false},
            {SpiritMode::Pursue, 0.0, true},
        };
        cfg.releaseLimitOdo = 8;
        cfg.releaseLimitKoke = 22;
        cfg.inactivityLaunchMs = 3500.0;
        return cfg;
    }

    const double highStillnessMs = std::max(1500.0, 3500.0 - (safeGarden - 4) * 350.0);
    cfg.playerSpeed = 1.00;
    cfg.playerStillnessSpeed = 1.04;
    cfg.spiritSpeed = std::min(0.98, 0.90 + (safeGarden - 5) * 0.02);
    cfg.spiritWarpSpeed = 0.52;
    cfg.spiritStillnessSpeed = 0.62;
    cfg.alert1Remaining = 36;
    cfg.alert1Speed = 0.98;
    cfg.alert2Remaining = 16;
    cfg.alert2Speed = 1.04;
    cfg.stillnessDurationMs = highStillnessMs;
    cfg.stillnessFlashes = 4;
    cfg.waveSchedule = {
        {SpiritMode::Patrol, 4000.0, false},
        {SpiritMode::Pursue, 22000.0, false},
        {SpiritMode::Patrol, 3500.0, false},
        {SpiritMode::Pursue, 0.0, true},
    };
    cfg.releaseLimitOdo = 0;
    cfg.releaseLimitKoke = 8;
    cfg.inactivityLaunchMs = 3000.0;
    return cfg;
}

} // namespace kintsugi
