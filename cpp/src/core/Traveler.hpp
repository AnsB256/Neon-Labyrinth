#pragma once

#include "MapData.hpp"
#include "Types.hpp"

#include <vector>

namespace kintsugi {

/**
 * The Traveler — a quiet brushed-ink lantern moving across continuous tile coordinates
 * with instant 180-degree reversal, buffered corner-assist, and a dissolving ink trail.
 */
class Traveler {
public:
    double x = PLAYER_START_TILE.col + 0.5;
    double y = PLAYER_START_TILE.row + 0.5;
    Direction dir = Direction::Left;
    Direction queuedDir = Direction::Left;
    Direction facingDir = Direction::Left;
    bool isMoving = false;
    double breathPhase = 0.0;
    double shatterProgress = 0.0;
    int pickupPauseFrames = 0;

    std::vector<TrailMark> trail;

    Traveler();

    void reset();
    void queueDirection(Direction direction);
    TileCoord getTile() const;
    void addPickupPause(int frames);
    void update(double dtMs, double speedRatio, const Grid& grid);

private:
    double trailEmitAccumMs_ = 0.0;

    static bool canMoveInDirection(const Grid& grid, int col, int row, Direction direction);
};

} // namespace kintsugi
