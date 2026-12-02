#include "MapData.hpp"

#include <stdexcept>
#include <string>

namespace kintsugi {

namespace {

constexpr std::array<std::array<const char*, GRID_ROWS>, 3> GARDEN_LAYOUTS = {{
    // Garden 1 — Stone Garden
    {{
        "#####################", // 00
        "#.........#.........#", // 01
        "#o###.###.#.###.###o#", // 02
        "#...................#", // 03
        "#.###.#.#####.#.###.#", // 04
        "#.....#...#...#.....#", // 05
        "#####.###.#.###.#####", // 06
        "VVVV#.#.......#.#VVVV", // 07
        "VVVV#.#       #.#VVVV", // 08
        "#####.# ##-## #.#####", // 09
        "     .  #===#  .     ", // 10 (Warp corridor)
        "#####.# ##### #.#####", // 11
        "VVVV#.#       #.#VVVV", // 12
        "VVVV#.#.#####.#.#VVVV", // 13
        "#####.#...#...#.#####", // 14
        "#.........#.........#", // 15
        "#.###.###.#.###.###.#", // 16
        "#o..#....   ....#..o#", // 17
        "###.#.#.#####.#.#.###", // 18
        "#.....#...#...#.....#", // 19
        "#.#######.#.#######.#", // 20
        "#...................#", // 21
        "#####################", // 22
    }},

    // Garden 2 — Moss Courtyard
    {{
        "#####################", // 00
        "#o....#.......#....o#", // 01
        "#.###.#.#####.#.###.#", // 02
        "#.#...#...#...#...#.#", // 03
        "#.#.#####.#.#####.#.#", // 04
        "#.........#.........#", // 05
        "#####.#.#####.#.#####", // 06
        "VVVV#.#.......#.#VVVV", // 07
        "VVVV#.#       #.#VVVV", // 08
        "#####.# ##-## #.#####", // 09
        "     .  #===#  .     ", // 10 (Warp corridor)
        "#####.# ##### #.#####", // 11
        "VVVV#.#       #.#VVVV", // 12
        "VVVV#.##.###.##.#VVVV", // 13
        "#####.##.....##.#####", // 14
        "#........###........#", // 15
        "#.###.##.###.##.###.#", // 16
        "#.#.....     .....#.#", // 17
        "#.#.###.#####.###.#.#", // 18
        "#o..#.....#.....#..o#", // 19
        "###.#.###.#.###.#.###", // 20
        "#.........#.........#", // 21
        "#####################", // 22
    }},

    // Garden 3 — Bamboo Cloister
    {{
        "#####################", // 00
        "#...................#", // 01
        "#.###.####.####.###.#", // 02
        "#o..#....#.#....#..o#", // 03
        "###.#.##.#.#.##.#.###", // 04
        "#...................#", // 05
        "#####.#.#####.#.#####", // 06
        "VVVV#.#.......#.#VVVV", // 07
        "VVVV#.#       #.#VVVV", // 08
        "#####.# ##-## #.#####", // 09
        "     .  #===#  .     ", // 10 (Warp corridor)
        "#####.# ##### #.#####", // 11
        "VVVV#.#       #.#VVVV", // 12
        "VVVV#.#.......#.#VVVV", // 13
        "#####.#.#####.#.#####", // 14
        "#...................#", // 15
        "###.#.##.###.##.#.###", // 16
        "#o..#....   ....#..o#", // 17
        "#.###.###.#.###.###.#", // 18
        "#.....#...#...#.....#", // 19
        "#.###.#.#####.#.###.#", // 20
        "#...................#", // 21
        "#####################", // 22
    }}
}};

TileType charToTile(char ch) {
    switch (ch) {
        case '#': return TileType::Wall;
        case 'V': return TileType::Void;
        case '.': return TileType::Dewdrop;
        case 'o': return TileType::EmberSeal;
        case '-': return TileType::SanctuaryGate;
        case '=': return TileType::SanctuaryFloor;
        case ' ': return TileType::Empty;
        default:
            throw std::runtime_error(std::string("Unexpected garden tile character: ") + ch);
    }
}

} // namespace

Grid createGardenGrid(int layoutIndex) {
    const int count = static_cast<int>(GARDEN_LAYOUTS.size());
    const int safeIndex = ((layoutIndex % count) + count) % count;
    const auto& raw = GARDEN_LAYOUTS[static_cast<std::size_t>(safeIndex)];

    Grid grid{};
    for (int r = 0; r < GRID_ROWS; ++r) {
        for (int c = 0; c < GRID_COLS; ++c) {
            grid[static_cast<std::size_t>(r)][static_cast<std::size_t>(c)] = charToTile(raw[static_cast<std::size_t>(r)][c]);
        }
    }
    return grid;
}

int wrapCol(int col) {
    const int mod = col % GRID_COLS;
    return mod < 0 ? mod + GRID_COLS : mod;
}

TileType getTile(const Grid& grid, int col, int row) {
    if (row < 0 || row >= GRID_ROWS) {
        return TileType::Wall;
    }
    if (row == WARP_ROW && (col < 0 || col >= GRID_COLS)) {
        return TileType::Empty;
    }
    if (col < 0 || col >= GRID_COLS) {
        return TileType::Wall;
    }
    return grid[static_cast<std::size_t>(row)][static_cast<std::size_t>(col)];
}

bool isWalkableForPlayer(const Grid& grid, int col, int row) {
    const TileType tile = getTile(grid, col, row);
    return tile == TileType::Empty || tile == TileType::Dewdrop || tile == TileType::EmberSeal;
}

bool isWalkableForSpirit(const Grid& grid, int col, int row, bool allowSanctuaryGate) {
    const TileType tile = getTile(grid, col, row);
    if (tile == TileType::Empty || tile == TileType::Dewdrop || tile == TileType::EmberSeal) {
        return true;
    }
    if (allowSanctuaryGate && (tile == TileType::SanctuaryGate || tile == TileType::SanctuaryFloor)) {
        return true;
    }
    return false;
}

bool isWarpTile(int col, int row) {
    if (row != WARP_ROW) return false;
    return col <= WARP_LEFT_MAX_COL || col >= WARP_RIGHT_MIN_COL;
}

CollectibleCounts countCollectibles(const Grid& grid) {
    CollectibleCounts counts{};
    for (int r = 0; r < GRID_ROWS; ++r) {
        for (int c = 0; c < GRID_COLS; ++c) {
            const TileType tile = grid[static_cast<std::size_t>(r)][static_cast<std::size_t>(c)];
            if (tile == TileType::Dewdrop) {
                counts.dewdrops++;
            } else if (tile == TileType::EmberSeal) {
                counts.emberSeals++;
            }
        }
    }
    counts.total = counts.dewdrops + counts.emberSeals;
    return counts;
}

} // namespace kintsugi
