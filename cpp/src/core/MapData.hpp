#pragma once

#include "Constants.hpp"
#include "Types.hpp"

#include <array>

namespace kintsugi {

using Grid = std::array<std::array<TileType, GRID_COLS>, GRID_ROWS>;

struct CollectibleCounts {
    int dewdrops = 0;
    int emberSeals = 0;
    int total = 0;
};

Grid createGardenGrid(int layoutIndex = 0);
int wrapCol(int col);
TileType getTile(const Grid& grid, int col, int row);
bool isWalkableForPlayer(const Grid& grid, int col, int row);
bool isWalkableForSpirit(const Grid& grid, int col, int row, bool allowSanctuaryGate);
bool isWarpTile(int col, int row);
CollectibleCounts countCollectibles(const Grid& grid);

} // namespace kintsugi
