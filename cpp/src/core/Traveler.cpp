#include "Traveler.hpp"

#include "Constants.hpp"

#include <algorithm>
#include <cmath>

namespace kintsugi {

namespace {
constexpr double CORNER_SNAP_WINDOW = 0.42;
constexpr double AXIS_EPSILON = 0.0001;
constexpr double TRAIL_EMIT_INTERVAL_MS = 55.0;
constexpr std::size_t MAX_TRAIL_MARKS = 28;
} // namespace

Traveler::Traveler() {
    reset();
}

void Traveler::reset() {
    x = PLAYER_START_TILE.col + 0.5;
    y = PLAYER_START_TILE.row + 0.5;
    dir = Direction::Left;
    queuedDir = Direction::Left;
    facingDir = Direction::Left;
    isMoving = false;
    breathPhase = 0.0;
    shatterProgress = 0.0;
    pickupPauseFrames = 0;
    trail.clear();
    trailEmitAccumMs_ = 0.0;
}

void Traveler::queueDirection(Direction direction) {
    if (direction != Direction::None) {
        queuedDir = direction;
    }
}

TileCoord Traveler::getTile() const {
    return {
        wrapCol(static_cast<int>(std::floor(x))),
        static_cast<int>(std::floor(y))
    };
}

void Traveler::addPickupPause(int frames) {
    pickupPauseFrames = std::max(pickupPauseFrames, frames);
}

bool Traveler::canMoveInDirection(const Grid& grid, int col, int row, Direction direction) {
    const DirVec vec = directionVector(direction);
    const int nextRow = row + vec.dy;
    const int rawNextCol = col + vec.dx;
    const int nextCol = (nextRow == WARP_ROW) ? wrapCol(rawNextCol) : rawNextCol;
    return isWalkableForPlayer(grid, nextCol, nextRow);
}

void Traveler::update(double dtMs, double speedRatio, const Grid& grid) {
    breathPhase = std::fmod(breathPhase + dtMs * 0.0035, 1.0);

    // Age and dissolve existing impermanent trail marks
    for (auto it = trail.begin(); it != trail.end();) {
        it->ageMs += dtMs;
        if (it->ageMs >= it->maxAgeMs) {
            it = trail.erase(it);
        } else {
            ++it;
        }
    }

    if (pickupPauseFrames > 0) {
        pickupPauseFrames--;
        return;
    }

    const double step = (BASE_SPEED_TILES_PER_SEC * speedRatio * dtMs) / 1000.0;
    const int curCol = static_cast<int>(std::floor(x));
    const int curRow = static_cast<int>(std::floor(y));
    const double centerX = curCol + 0.5;
    const double centerY = curRow + 0.5;

    // 1. Instant 180-degree lane reversal
    if (queuedDir != Direction::None && queuedDir == oppositeDirection(dir)) {
        dir = queuedDir;
        facingDir = dir;
    }

    // 2. Buffered perpendicular turn with corner-assist window
    if (queuedDir != Direction::None &&
        queuedDir != dir &&
        canMoveInDirection(grid, wrapCol(curCol), curRow, queuedDir)) {
        const bool wantHoriz = isHorizontal(queuedDir);
        const double distFromAxis = wantHoriz ? std::abs(y - centerY) : std::abs(x - centerX);
        if (distFromAxis <= CORNER_SNAP_WINDOW) {
            dir = queuedDir;
            facingDir = dir;
        }
    }

    // 3. Resume from standstill if queued path opens
    if (dir == Direction::None &&
        queuedDir != Direction::None &&
        canMoveInDirection(grid, wrapCol(curCol), curRow, queuedDir)) {
        dir = queuedDir;
        facingDir = dir;
    }

    if (dir == Direction::None) {
        isMoving = false;
        return;
    }

    const DirVec vec = directionVector(dir);
    const bool movingHoriz = isHorizontal(dir);
    const double prevX = x;
    const double prevY = y;

    // Smooth perpendicular alignment toward corridor centerline
    if (movingHoriz) {
        const double dy = centerY - y;
        if (std::abs(dy) > AXIS_EPSILON) {
            y += (dy > 0.0 ? 1.0 : -1.0) * std::min(std::abs(dy), step);
        } else {
            y = centerY;
        }
    } else {
        const double dx = centerX - x;
        if (std::abs(dx) > AXIS_EPSILON) {
            x += (dx > 0.0 ? 1.0 : -1.0) * std::min(std::abs(dx), step);
        } else {
            x = centerX;
        }
    }

    // Forward advance with clean wall clamp at tile center
    const bool canContinue = canMoveInDirection(grid, wrapCol(curCol), curRow, dir);
    if (movingHoriz) {
        const double nextX = x + vec.dx * step;
        if (!canContinue && ((vec.dx > 0 && nextX >= centerX) || (vec.dx < 0 && nextX <= centerX))) {
            x = centerX;
        } else {
            x = nextX;
        }
    } else {
        const double nextY = y + vec.dy * step;
        if (!canContinue && ((vec.dy > 0 && nextY >= centerY) || (vec.dy < 0 && nextY <= centerY))) {
            y = centerY;
        } else {
            y = nextY;
        }
    }

    // Horizontal warp corridor wrap on WARP_ROW
    if (static_cast<int>(std::floor(y)) == WARP_ROW) {
        if (x < 0.0) {
            x += GRID_COLS;
        } else if (x >= GRID_COLS) {
            x -= GRID_COLS;
        }
    }

    isMoving = (std::abs(x - prevX) > AXIS_EPSILON) || (std::abs(y - prevY) > AXIS_EPSILON);
    if (isMoving) {
        facingDir = dir;
        trailEmitAccumMs_ += dtMs;
        if (trailEmitAccumMs_ >= TRAIL_EMIT_INTERVAL_MS) {
            trailEmitAccumMs_ = 0.0;
            if (trail.size() >= MAX_TRAIL_MARKS) {
                trail.erase(trail.begin());
            }
            trail.push_back(TrailMark{prevX, prevY, 0.0, 1250.0});
        }
    }
}

} // namespace kintsugi
