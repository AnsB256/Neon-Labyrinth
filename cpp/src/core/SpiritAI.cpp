#include "SpiritAI.hpp"

#include "Constants.hpp"

#include <algorithm>
#include <cmath>
#include <limits>
#include <vector>

namespace kintsugi {

int squaredDistance(TileCoord a, TileCoord b) {
    const int dc = a.col - b.col;
    const int dr = a.row - b.row;
    return dc * dc + dr * dr;
}

TileCoord computeSpiritTargetTile(const SpiritTargetingInput& input) {
    if (input.mode == SpiritMode::Returning) {
        return SANCTUARY_EXIT_TILE;
    }
    if (input.mode == SpiritMode::Patrol) {
        return PATROL_ANCHORS[spiritIndex(input.spiritId)];
    }
    if (input.mode == SpiritMode::Stillness) {
        return input.spiritTile;
    }

    switch (input.spiritId) {
        case SpiritId::Aka:
            return input.playerTile;

        case SpiritId::Ai: {
            const DirVec vec = directionVector(input.playerDir);
            return {
                input.playerTile.col + vec.dx * 3,
                input.playerTile.row + vec.dy * 3
            };
        }

        case SpiritId::Odo: {
            const DirVec vec = directionVector(input.playerDir);
            const int leadCol = input.playerTile.col + vec.dx * 2;
            const int leadRow = input.playerTile.row + vec.dy * 2;
            return {
                leadCol + (leadCol - input.akaTile.col),
                leadRow + (leadRow - input.akaTile.row)
            };
        }

        case SpiritId::Koke: {
            const int distSq = squaredDistance(input.spiritTile, input.playerTile);
            if (distSq >= 36) {
                return input.playerTile;
            }
            return PATROL_ANCHORS[spiritIndex(SpiritId::Koke)];
        }
    }
    return input.playerTile;
}

Direction chooseNextSpiritDirection(const SpiritDirectionOptions& options) {
    const Direction reverseDir = oppositeDirection(options.currentDir);
    std::vector<Direction> validCandidates;
    validCandidates.reserve(4);

    for (Direction candidate : DIRECTION_PRIORITY) {
        if (candidate == reverseDir && options.currentDir != Direction::None) {
            continue;
        }
        const DirVec vec = directionVector(candidate);
        const int nextRow = options.tile.row + vec.dy;
        const int rawNextCol = options.tile.col + vec.dx;
        const int nextCol = (nextRow == WARP_ROW) ? wrapCol(rawNextCol) : rawNextCol;

        if (isWalkableForSpirit(options.grid, nextCol, nextRow, options.allowSanctuaryGate)) {
            validCandidates.push_back(candidate);
        }
    }

    if (validCandidates.empty()) {
        if (reverseDir != Direction::None) {
            const DirVec vec = directionVector(reverseDir);
            const int nextRow = options.tile.row + vec.dy;
            const int rawNextCol = options.tile.col + vec.dx;
            const int nextCol = (nextRow == WARP_ROW) ? wrapCol(rawNextCol) : rawNextCol;
            if (isWalkableForSpirit(options.grid, nextCol, nextRow, options.allowSanctuaryGate)) {
                return reverseDir;
            }
        }
        return options.currentDir;
    }

    if (options.mode == SpiritMode::Stillness) {
        const double r = options.randomFn ? std::clamp(options.randomFn(), 0.0, 0.999999) : 0.0;
        const std::size_t idx = static_cast<std::size_t>(std::floor(r * static_cast<double>(validCandidates.size())));
        return validCandidates[std::min(idx, validCandidates.size() - 1)];
    }

    Direction bestDir = validCandidates.front();
    int bestDistSq = std::numeric_limits<int>::max();

    for (Direction candidate : validCandidates) {
        const DirVec vec = directionVector(candidate);
        const TileCoord coord{options.tile.col + vec.dx, options.tile.row + vec.dy};
        const int distSq = squaredDistance(coord, options.targetTile);
        if (distSq < bestDistSq) {
            bestDistSq = distSq;
            bestDir = candidate;
        }
    }
    return bestDir;
}

} // namespace kintsugi
