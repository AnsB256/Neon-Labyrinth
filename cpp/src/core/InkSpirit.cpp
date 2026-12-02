#include "InkSpirit.hpp"

#include "Constants.hpp"
#include "SpiritAI.hpp"

#include <algorithm>
#include <cmath>

namespace kintsugi {

namespace {
constexpr double SANCTUARY_CENTER_X = SANCTUARY_CENTER_TILE.col + 0.5; // 10.5
constexpr double SANCTUARY_CENTER_Y = SANCTUARY_CENTER_TILE.row + 0.5; // 10.5
constexpr double SANCTUARY_EXIT_Y = SANCTUARY_EXIT_TILE.row + 0.5;     // 8.5
constexpr double SANCTUARY_BOB_TOP = 10.18;
constexpr double SANCTUARY_BOB_BOTTOM = 10.82;
} // namespace

InkSpirit::InkSpirit(SpiritId spiritId) : id(spiritId) {
    reset(SpiritMode::Patrol);
}

void InkSpirit::reset(SpiritMode initialWaveMode) {
    const TileCoord start = SPIRIT_START_TILES[spiritIndex(id)];
    x = start.col + 0.5;
    y = start.row + 0.5;
    mode = initialWaveMode;
    reversePending = false;
    animPhase = 0.0;
    lastDecisionCol_ = -999;
    lastDecisionRow_ = -999;

    if (id == SpiritId::Aka) {
        sanctuaryState = SanctuaryState::Active;
        dir = Direction::Left;
    } else {
        sanctuaryState = SanctuaryState::Docked;
        dir = (id == SpiritId::Ai) ? Direction::Down : Direction::Up;
    }
}

TileCoord InkSpirit::getTile() const {
    return {
        wrapCol(static_cast<int>(std::floor(x))),
        static_cast<int>(std::floor(y))
    };
}

void InkSpirit::launchFromSanctuary() {
    if (sanctuaryState == SanctuaryState::Docked) {
        sanctuaryState = SanctuaryState::Launching;
    }
}

void InkSpirit::setGlobalWaveMode(SpiritMode waveMode, bool triggerReverse) {
    if (mode == SpiritMode::Patrol || mode == SpiritMode::Pursue) {
        mode = waveMode;
        if (triggerReverse) {
            reversePending = true;
        }
    }
}

void InkSpirit::triggerStillness(double durationMs) {
    if (mode == SpiritMode::Returning) {
        return;
    }
    if (sanctuaryState == SanctuaryState::Active) {
        reversePending = true;
    }
    if (durationMs > 0.0) {
        mode = SpiritMode::Stillness;
    }
}

void InkSpirit::endStillness(SpiritMode globalWaveMode) {
    if (mode == SpiritMode::Stillness) {
        mode = globalWaveMode;
    }
}

void InkSpirit::markCalmed() {
    mode = SpiritMode::Returning;
    reversePending = false;
    lastDecisionCol_ = -999;
    lastDecisionRow_ = -999;
}

double InkSpirit::getSpeedRatio(const GardenConfig& config, int alertTier) const {
    if (mode == SpiritMode::Returning) {
        return RETURN_SPEED_RATIO;
    }
    if (sanctuaryState == SanctuaryState::Docked || sanctuaryState == SanctuaryState::Launching) {
        return SANCTUARY_SPEED_RATIO;
    }

    const TileCoord tile = getTile();
    if (isWarpTile(tile.col, tile.row)) {
        return config.spiritWarpSpeed;
    }
    if (mode == SpiritMode::Stillness) {
        return config.spiritStillnessSpeed;
    }
    if (id == SpiritId::Aka && alertTier == 2) {
        return config.alert2Speed;
    }
    if (id == SpiritId::Aka && alertTier == 1) {
        return config.alert1Speed;
    }
    return config.spiritSpeed;
}

void InkSpirit::update(const SpiritUpdateContext& ctx) {
    animPhase = std::fmod(animPhase + ctx.dtMs * 0.0032, 1.0);

    const double speedRatio = getSpeedRatio(ctx.gardenConfig, ctx.alertTier);
    const double step = (BASE_SPEED_TILES_PER_SEC * speedRatio * ctx.dtMs) / 1000.0;

    switch (sanctuaryState) {
        case SanctuaryState::Docked:
            updateDocked(step);
            return;
        case SanctuaryState::Launching:
            updateLaunching(step);
            return;
        case SanctuaryState::Rebooting:
            updateRebooting(step, ctx.globalWaveMode);
            return;
        case SanctuaryState::Active:
            updateActive(step, ctx);
            return;
    }
}

void InkSpirit::updateDocked(double step) {
    if (dir != Direction::Up && dir != Direction::Down) {
        dir = Direction::Up;
    }
    y += (dir == Direction::Up ? -step * 0.65 : step * 0.65);
    if (y <= SANCTUARY_BOB_TOP) {
        y = SANCTUARY_BOB_TOP;
        dir = Direction::Down;
    } else if (y >= SANCTUARY_BOB_BOTTOM) {
        y = SANCTUARY_BOB_BOTTOM;
        dir = Direction::Up;
    }
}

void InkSpirit::updateLaunching(double step) {
    const double dx = SANCTUARY_CENTER_X - x;
    if (std::abs(dx) > 0.02) {
        x += (dx > 0.0 ? 1.0 : -1.0) * std::min(std::abs(dx), step);
        dir = (dx > 0.0) ? Direction::Right : Direction::Left;
        return;
    }
    x = SANCTUARY_CENTER_X;

    const double dy = SANCTUARY_EXIT_Y - y;
    if (std::abs(dy) > 0.02) {
        y += (dy > 0.0 ? 1.0 : -1.0) * std::min(std::abs(dy), step);
        dir = Direction::Up;
        return;
    }

    y = SANCTUARY_EXIT_Y;
    sanctuaryState = SanctuaryState::Active;
    dir = reversePending ? Direction::Right : Direction::Left;
    reversePending = false;
    lastDecisionCol_ = -999;
    lastDecisionRow_ = -999;
}

void InkSpirit::updateRebooting(double step, SpiritMode globalWaveMode) {
    const double startX = SPIRIT_START_TILES[spiritIndex(id)].col + 0.5;
    const double dockX = (id == SpiritId::Aka) ? SANCTUARY_CENTER_X : startX;

    if (y < SANCTUARY_CENTER_Y - 0.02) {
        x = SANCTUARY_CENTER_X;
        dir = Direction::Down;
        y = std::min(SANCTUARY_CENTER_Y, y + step);
        return;
    }
    y = SANCTUARY_CENTER_Y;

    const double dx = dockX - x;
    if (std::abs(dx) > 0.02) {
        x += (dx > 0.0 ? 1.0 : -1.0) * std::min(std::abs(dx), step);
        dir = (dx > 0.0) ? Direction::Right : Direction::Left;
        return;
    }
    x = dockX;

    mode = globalWaveMode;
    sanctuaryState = SanctuaryState::Launching;
    dir = Direction::Up;
    reversePending = false;
    lastDecisionCol_ = -999;
    lastDecisionRow_ = -999;
}

void InkSpirit::updateActive(double step, const SpiritUpdateContext& ctx) {
    // Returning wisp reaches sanctuary entrance
    if (mode == SpiritMode::Returning &&
        std::abs(x - SANCTUARY_CENTER_X) <= step + 0.14 &&
        std::abs(y - SANCTUARY_EXIT_Y) <= 0.25) {
        x = SANCTUARY_CENTER_X;
        y = SANCTUARY_EXIT_Y;
        sanctuaryState = SanctuaryState::Rebooting;
        dir = Direction::Down;
        lastDecisionCol_ = -999;
        lastDecisionRow_ = -999;
        return;
    }

    // Immediate in-lane reversal on mode shift / Stillness trigger
    if (reversePending) {
        const Direction rev = oppositeDirection(dir);
        if (rev != Direction::None) {
            const TileCoord curTile = getTile();
            const DirVec revVec = directionVector(rev);
            const int revRow = curTile.row + revVec.dy;
            const int revCol = (revRow == WARP_ROW) ? wrapCol(curTile.col + revVec.dx) : (curTile.col + revVec.dx);

            const bool aligned = isHorizontal(rev)
                ? (std::abs(y - (curTile.row + 0.5)) < 0.15)
                : (std::abs(x - (curTile.col + 0.5)) < 0.15);

            if (aligned && isWalkableForSpirit(ctx.grid, revCol, revRow, false)) {
                dir = rev;
                reversePending = false;
                lastDecisionCol_ = -999;
                lastDecisionRow_ = -999;
            }
        }
    }

    double remaining = step;
    int guard = 0;

    while (remaining > 0.0001 && guard < 3) {
        guard++;
        const DirVec vec = directionVector(dir);
        const int curCol = static_cast<int>(std::floor(x));
        const int curRow = static_cast<int>(std::floor(y));
        const int wrappedCol = wrapCol(curCol);
        const double centerX = curCol + 0.5;
        const double centerY = curRow + 0.5;

        double distToCenter = -1.0;
        if (vec.dx > 0) distToCenter = centerX - x;
        else if (vec.dx < 0) distToCenter = x - centerX;
        else if (vec.dy > 0) distToCenter = centerY - y;
        else if (vec.dy < 0) distToCenter = y - centerY;

        const bool alreadyDecided = (lastDecisionCol_ == wrappedCol && lastDecisionRow_ == curRow);

        if (distToCenter >= -0.0001 && distToCenter <= remaining && !alreadyDecided) {
            x = centerX;
            y = centerY;
            remaining = std::max(0.0, remaining - std::max(0.0, distToCenter));
            lastDecisionCol_ = wrappedCol;
            lastDecisionRow_ = curRow;

            const TileCoord decisionTile{wrappedCol, curRow};
            const SpiritMode effectiveMode =
                (id == SpiritId::Aka && ctx.alertTier > 0 && mode == SpiritMode::Patrol)
                    ? SpiritMode::Pursue
                    : mode;

            const TileCoord targetTile = computeSpiritTargetTile({
                id,
                decisionTile,
                effectiveMode,
                ctx.playerTile,
                ctx.playerDir,
                ctx.akaTile
            });

            dir = chooseNextSpiritDirection({
                ctx.grid,
                decisionTile,
                dir,
                effectiveMode,
                targetTile,
                false,
                ctx.randomFn
            });
        } else {
            const DirVec moveVec = directionVector(dir);
            const double nextX = x + moveVec.dx * remaining;
            const double nextY = y + moveVec.dy * remaining;

            const int nextCol = static_cast<int>(std::floor(nextX));
            const int nextRow = static_cast<int>(std::floor(nextY));
            const int wrappedNextCol = (nextRow == WARP_ROW) ? wrapCol(nextCol) : nextCol;

            if ((nextCol != curCol || nextRow != curRow) &&
                !isWalkableForSpirit(ctx.grid, wrappedNextCol, nextRow, false)) {
                x = centerX;
                y = centerY;
                lastDecisionCol_ = -999;
                lastDecisionRow_ = -999;
                break;
            }

            x = nextX;
            y = nextY;
            remaining = 0.0;

            if (static_cast<int>(std::floor(y)) == WARP_ROW) {
                if (x < 0.0) {
                    x += GRID_COLS;
                    lastDecisionCol_ = -999;
                    lastDecisionRow_ = -999;
                } else if (x >= GRID_COLS) {
                    x -= GRID_COLS;
                    lastDecisionCol_ = -999;
                    lastDecisionRow_ = -999;
                }
            }
        }
    }
}

} // namespace kintsugi
