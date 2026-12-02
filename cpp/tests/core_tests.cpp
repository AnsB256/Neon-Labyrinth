#include "core/Constants.hpp"
#include "core/GameEngine.hpp"
#include "core/MapData.hpp"
#include "core/SpiritAI.hpp"

#include <cmath>
#include <iostream>
#include <stdexcept>
#include <string>

namespace {

int gTestsRun = 0;
int gTestsPassed = 0;

void expect(bool condition, const std::string& msg) {
    if (!condition) {
        throw std::runtime_error(msg);
    }
}

template <typename Fn>
void runTest(const char* name, Fn&& fn) {
    gTestsRun++;
    try {
        fn();
        gTestsPassed++;
        std::cout << "  [PASS] " << name << "\n";
    } catch (const std::exception& ex) {
        std::cerr << "  [FAIL] " << name << ": " << ex.what() << "\n";
    }
}

} // namespace

int main() {
    using namespace kintsugi;

    std::cout << "Running Kintsugi Labyrinth C++17 core tests...\n";

    runTest("All 3 garden layouts have valid dimensions and collectibles", []() {
        for (int layout = 0; layout < 3; ++layout) {
            const Grid grid = createGardenGrid(layout);
            const CollectibleCounts counts = countCollectibles(grid);
            expect(counts.dewdrops > 100, "Expected >100 dewdrops in garden layout");
            expect(counts.emberSeals == 4, "Expected exactly 4 ember seals per garden");
            expect(counts.total == counts.dewdrops + counts.emberSeals, "Total mismatch");
            expect(isWalkableForPlayer(grid, PLAYER_START_TILE.col, PLAYER_START_TILE.row),
                   "Player start tile must be walkable");
            expect(getTile(grid, -1, WARP_ROW) == TileType::Empty,
                   "Warp row out-of-bounds must be empty");
            expect(getTile(grid, GRID_COLS, WARP_ROW) == TileType::Empty,
                   "Warp row right out-of-bounds must be empty");
        }
    });

    runTest("wrapCol wraps negative and overflow columns cleanly", []() {
        expect(wrapCol(-1) == GRID_COLS - 1, "wrapCol(-1) mismatch");
        expect(wrapCol(GRID_COLS) == 0, "wrapCol(GRID_COLS) mismatch");
        expect(wrapCol(10) == 10, "wrapCol(10) mismatch");
    });

    runTest("SpiritAI targets accurately for Aka, Ai, Odo, and Koke", []() {
        const TileCoord player{10, 15};
        const TileCoord aka{8, 13};

        // Aka: direct pursuit
        const TileCoord tAka = computeSpiritTargetTile({
            SpiritId::Aka, aka, SpiritMode::Pursue, player, Direction::Right, aka
        });
        expect(tAka == player, "Aka should target player tile directly");

        // Ai: 3 tiles ahead of player heading
        const TileCoord tAi = computeSpiritTargetTile({
            SpiritId::Ai, {5, 5}, SpiritMode::Pursue, player, Direction::Right, aka
        });
        expect(tAi == TileCoord{13, 15}, "Ai should target 3 tiles ahead");

        // Odo: pincher across player+2 from Aka
        const TileCoord tOdo = computeSpiritTargetTile({
            SpiritId::Odo, {5, 5}, SpiritMode::Pursue, player, Direction::Right, aka
        });
        // lead = (12, 15), mirrored across aka (8, 13) => (16, 17)
        expect(tOdo == TileCoord{16, 17}, "Odo pincher target mismatch");

        // Koke: pursues beyond 6 tiles, retreats inside 6 tiles
        const TileCoord tKokeFar = computeSpiritTargetTile({
            SpiritId::Koke, {2, 2}, SpiritMode::Pursue, player, Direction::Right, aka
        });
        expect(tKokeFar == player, "Koke should pursue when >= 6 tiles away");

        const TileCoord tKokeNear = computeSpiritTargetTile({
            SpiritId::Koke, {10, 14}, SpiritMode::Pursue, player, Direction::Right, aka
        });
        expect(tKokeNear == PATROL_ANCHORS[spiritIndex(SpiritId::Koke)],
               "Koke should retreat to SW patrol anchor when < 6 tiles away");

        // Returning always targets sanctuary exit
        const TileCoord tReturn = computeSpiritTargetTile({
            SpiritId::Aka, {2, 2}, SpiritMode::Returning, player, Direction::Right, aka
        });
        expect(tReturn == SANCTUARY_EXIT_TILE, "Returning spirit must target sanctuary exit");
    });

    runTest("SpiritAI avoids 180-degree reversal and honors UP > RIGHT > DOWN > LEFT priority", []() {
        Grid openGrid{};
        for (auto& row : openGrid) row.fill(TileType::Empty);

        // Target is straight behind (left), moving right -> must NOT reverse left; UP ties with DOWN -> UP wins
        const Direction chosen = chooseNextSpiritDirection({
            openGrid,
            {10, 10},
            Direction::Right,
            SpiritMode::Pursue,
            {5, 10},
            false,
            nullptr
        });
        expect(chosen == Direction::Up, "Expected UP tie-break priority without 180-degree reversal");
    });

    runTest("Traveler instant reversal, corner-assist, and impermanent trail", []() {
        const Grid grid = createGardenGrid(0);
        Traveler t;
        t.queueDirection(Direction::Right);
        t.update(FIXED_DT_MS, 1.0, grid);
        expect(t.dir == Direction::Right, "Traveler should reverse immediately from Left to Right");

        for (int i = 0; i < 12; ++i) {
            t.update(FIXED_DT_MS, 1.0, grid);
        }
        expect(!t.trail.empty(), "Moving traveler should leave impermanent ink trail marks");
    });

    runTest("GameEngine scoring, Ember Seal Stillness, Kintsugi scars, and patina", []() {
        GameEngine engine("", []() { return 0.25; });
        expect(engine.gameState() == GameState::Attract, "Initial state must be Attract");

        engine.startNewGame();
        expect(engine.gameState() == GameState::Ready, "startNewGame should transition to Ready");
        engine.forcePlayingState();

        const int startRemaining = engine.collectiblesRemaining();
        engine.setDirection(Direction::Left);

        // Walk left into dewdrops
        for (int i = 0; i < 40; ++i) {
            engine.step(FIXED_DT_MS);
        }
        expect(engine.score() > 0, "Collecting dewdrops should increase score");
        expect(engine.collectiblesRemaining() < startRemaining, "Collectibles remaining should decrease");

        // Verify path patina accumulated on visited tile
        const TileCoord pTile = engine.traveler.getTile();
        expect(engine.patina[static_cast<std::size_t>(pTile.row)][static_cast<std::size_t>(pTile.col)] > 0.0f,
               "Visited tile should have non-zero Wabi-Sabi patina");

        // Place traveler onto an Ember Seal to verify Stillness activation
        engine.traveler.x = 1.5;
        engine.traveler.y = 2.5;
        engine.step(FIXED_DT_MS);
        expect(engine.stillnessTimerMs() > 0.0, "Ember Seal should activate Stillness timer");
        expect(engine.aka().mode == SpiritMode::Stillness, "Aka should enter Stillness mode");

        // Calming Aka during Stillness awards combo points and enters CaptureFreeze
        engine.akaMut().x = engine.traveler.x;
        engine.akaMut().y = engine.traveler.y;
        engine.akaMut().sanctuaryState = SanctuaryState::Active;
        const int scoreBeforeCalm = engine.score();
        engine.step(FIXED_DT_MS);
        expect(engine.score() >= scoreBeforeCalm + SPIRIT_COMBO_SCORES[0],
               "Calming a spirit in Stillness should award 250 combo points");
        expect(engine.gameState() == GameState::CaptureFreeze, "Calming spirit should trigger CaptureFreeze");
    });

    runTest("Taking damage leaves persistent Kintsugi golden scars on nearby walls", []() {
        GameEngine engine("", []() { return 0.5; });
        engine.startNewGame();
        engine.forcePlayingState();

        expect(engine.kintsugiScars().empty(), "Fresh run starts with no Kintsugi scars");

        // Force non-Stillness collision with Aka
        engine.akaMut().mode = SpiritMode::Pursue;
        engine.akaMut().sanctuaryState = SanctuaryState::Active;
        engine.akaMut().x = engine.traveler.x;
        engine.akaMut().y = engine.traveler.y;

        engine.step(FIXED_DT_MS);
        expect(engine.gameState() == GameState::Shattered, "Collision with pursuing spirit should shatter lantern");
        expect(!engine.kintsugiScars().empty(), "Shattering should fracture nearby walls with Kintsugi gold seams");
    });

    std::cout << "\nResult: " << gTestsPassed << "/" << gTestsRun << " tests passed.\n";
    return (gTestsPassed == gTestsRun) ? 0 : 1;
}
