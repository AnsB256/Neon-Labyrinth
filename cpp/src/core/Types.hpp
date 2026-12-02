#pragma once

#include <array>
#include <cstdint>
#include <string>
#include <vector>

namespace kintsugi {

enum class Direction : uint8_t {
    None = 0,
    Up,
    Left,
    Down,
    Right
};

enum class TileType : uint8_t {
    Void = 0,
    Wall = 1,
    Empty = 2,
    Dewdrop = 3,       // Formerly Data Shard
    EmberSeal = 4,     // Formerly Overdrive Core (triggers Stillness)
    SanctuaryGate = 5, // Formerly Hub Gate
    SanctuaryFloor = 6 // Formerly Hub Interior
};

enum class SpiritId : uint8_t {
    Aka = 0,  // Vermilion — Direct Hunter (formerly Vector)
    Ai = 1,   // Indigo — Lead Flanker (formerly Mirage)
    Odo = 2,  // Ochre — Pincher Spirit (formerly Orbit)
    Koke = 3  // Moss — Zone Guardian (formerly Drift)
};

enum class SpiritMode : uint8_t {
    Patrol = 0,    // Contemplative corner wander
    Pursue = 1,    // Active pursuit
    Stillness = 2, // Calmed / vulnerable ink wisp (formerly Glitched)
    Returning = 3  // Drifting back to central sanctuary
};

enum class SanctuaryState : uint8_t {
    Active = 0,
    Docked = 1,
    Launching = 2,
    Rebooting = 3
};

enum class GameState : uint8_t {
    Attract = 0,
    Ready,
    Playing,
    Paused,
    CaptureFreeze,
    Shattered,
    GardenClear,
    GameOver
};

enum class RelicType : uint8_t {
    Chawan = 0,    // Cracked tea bowl (150)
    MossStone = 1, // Weathered garden stone (350)
    MapleLeaf = 2, // Autumn momiji leaf (600)
    Flute = 3,     // Bamboo shakuhachi (1000)
    ClayBell = 4,  // Ceramic furin wind bell (1800)
    GoldSeal = 5   // Kintsugi hanko seal (3000)
};

enum class ThemeMode : uint8_t {
    WashiLight = 0, // Warm rice paper, sumi ink, kintsugi gold
    SumiDark = 1    // Charcoal sumi-e night paper, pale stone, warm gold
};

struct TileCoord {
    int col = 0;
    int row = 0;

    bool operator==(const TileCoord& other) const {
        return col == other.col && row == other.row;
    }
    bool operator!=(const TileCoord& other) const {
        return !(*this == other);
    }
};

struct RelicSpec {
    RelicType type;
    int points;
    const char* label;
};

struct ActiveRelic {
    RelicType type = RelicType::Chawan;
    int points = 150;
    int col = 10;
    int row = 12;
    double remainingMs = 0.0;
};

struct FloatingScore {
    int id = 0;
    double x = 0.0;
    double y = 0.0;
    std::string text;
    bool isRelic = false;
    double remainingMs = 0.0;
    double maxMs = 950.0;
};

/** Expanding ink/water ripple spawned on dewdrop, ember, or capture events. */
struct InkRipple {
    double x = 0.0;
    double y = 0.0;
    double ageMs = 0.0;
    double durationMs = 520.0;
    double maxRadiusTiles = 0.9;
    bool isGold = false;
};

/** Golden Kintsugi crack vein baked into a wall tile after damage or garden completion. */
struct KintsugiScar {
    int col = 0;
    int row = 0;
    uint32_t seed = 0;
    double ageMs = 0.0; // Animates smoothly from 0 -> 1 over ~600ms
};

/** Impermanent fading breadcrumb along the traveler's recent path. */
struct TrailMark {
    double x = 0.0;
    double y = 0.0;
    double ageMs = 0.0;
    double maxAgeMs = 1400.0;
};

struct WavePhase {
    SpiritMode mode = SpiritMode::Patrol;
    double durationMs = 0.0; // <= 0 or huge means infinite
    bool infinite = false;
};

struct GardenConfig {
    int garden = 1;
    int layoutIndex = 0;
    const char* layoutName = "STONE GARDEN";
    RelicSpec relic{};
    double playerSpeed = 0.84;
    double playerStillnessSpeed = 0.94;
    double spiritSpeed = 0.74;
    double spiritWarpSpeed = 0.44;
    double spiritStillnessSpeed = 0.52;
    int alert1Remaining = 24;
    double alert1Speed = 0.80;
    int alert2Remaining = 10;
    double alert2Speed = 0.86;
    double stillnessDurationMs = 6500.0;
    int stillnessFlashes = 5;
    std::vector<WavePhase> waveSchedule;
    int releaseLimitOdo = 18;
    int releaseLimitKoke = 40;
    double inactivityLaunchMs = 4000.0;
};

struct PersistedPrefs {
    int highScore = 0;
    bool isMuted = false;
    ThemeMode theme = ThemeMode::WashiLight;
    bool showTouchPad = true;
};

struct SpiritTargetingInput {
    SpiritId spiritId = SpiritId::Aka;
    TileCoord spiritTile{};
    SpiritMode mode = SpiritMode::Patrol;
    TileCoord playerTile{};
    Direction playerDir = Direction::Left;
    TileCoord akaTile{};
};

enum class AudioCue : uint8_t {
    GardenBoot,
    DewdropPickup,
    StillnessStart,
    RelicPickup,
    SpiritCalmed,
    LanternShatter,
    GardenClear,
    BonusLantern
};

enum class AmbientState : uint8_t {
    None = 0,
    Calm,
    Stillness,
    Returning
};

struct AudioEvent {
    AudioCue cue = AudioCue::DewdropPickup;
    int param = 0; // e.g., combo index or pickup step
};

} // namespace kintsugi
