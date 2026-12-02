#pragma once

#include "MapData.hpp"
#include "Types.hpp"

#include <functional>

namespace kintsugi {

struct SpiritUpdateContext {
    double dtMs = 0.0;
    const Grid& grid;
    const GardenConfig& gardenConfig;
    SpiritMode globalWaveMode = SpiritMode::Patrol;
    TileCoord playerTile{};
    Direction playerDir = Direction::Left;
    TileCoord akaTile{};
    int alertTier = 0; // 0, 1, or 2
    std::function<double()> randomFn;
};

class InkSpirit {
public:
    SpiritId id;
    double x = SANCTUARY_CENTER_TILE.col + 0.5;
    double y = SANCTUARY_CENTER_TILE.row + 0.5;
    Direction dir = Direction::Left;
    SpiritMode mode = SpiritMode::Patrol;
    SanctuaryState sanctuaryState = SanctuaryState::Docked;
    bool reversePending = false;
    double animPhase = 0.0;

    explicit InkSpirit(SpiritId spiritId);

    void reset(SpiritMode initialWaveMode);
    TileCoord getTile() const;
    void launchFromSanctuary();
    void setGlobalWaveMode(SpiritMode waveMode, bool triggerReverse);
    void triggerStillness(double durationMs);
    void endStillness(SpiritMode globalWaveMode);
    void markCalmed();
    void update(const SpiritUpdateContext& ctx);

private:
    int lastDecisionCol_ = -999;
    int lastDecisionRow_ = -999;

    double getSpeedRatio(const GardenConfig& config, int alertTier) const;
    void updateDocked(double step);
    void updateLaunching(double step);
    void updateRebooting(double step, SpiritMode globalWaveMode);
    void updateActive(double step, const SpiritUpdateContext& ctx);
};

} // namespace kintsugi
