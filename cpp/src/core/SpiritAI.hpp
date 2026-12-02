#pragma once

#include "MapData.hpp"
#include "Types.hpp"

#include <functional>

namespace kintsugi {

int squaredDistance(TileCoord a, TileCoord b);

/**
 * Deterministic targeting rules for the four Wabi-Sabi Ink Spirits:
 * - AKA  (Vermilion): direct pursuit of the Traveler's tile.
 * - AI   (Indigo):    lead intercept 3 tiles ahead of the Traveler's heading.
 * - ODO  (Ochre):     flanking pincher projecting across the Traveler from Aka.
 * - KOKE (Moss):      zone guardian — pursues beyond 6 tiles, retreats to SW corner within 6 tiles.
 */
TileCoord computeSpiritTargetTile(const SpiritTargetingInput& input);

struct SpiritDirectionOptions {
    const Grid& grid;
    TileCoord tile{};
    Direction currentDir = Direction::Left;
    SpiritMode mode = SpiritMode::Patrol;
    TileCoord targetTile{};
    bool allowSanctuaryGate = false;
    std::function<double()> randomFn;
};

Direction chooseNextSpiritDirection(const SpiritDirectionOptions& options);

} // namespace kintsugi
