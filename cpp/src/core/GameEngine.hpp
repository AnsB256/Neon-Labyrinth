#pragma once

#include "Constants.hpp"
#include "InkSpirit.hpp"
#include "MapData.hpp"
#include "Traveler.hpp"
#include "Types.hpp"

#include <array>
#include <functional>
#include <optional>
#include <random>
#include <string>
#include <vector>

namespace kintsugi {

using PatinaGrid = std::array<std::array<float, GRID_COLS>, GRID_ROWS>;

class GameEngine {
public:
    Grid grid{};
    PatinaGrid patina{};
    Traveler traveler;
    std::array<InkSpirit, 4> spirits;

    explicit GameEngine(
        std::string prefsPath = "wabi_sabi_prefs.cfg",
        std::function<double()> randomFn = nullptr
    );

    // Commands
    void startNewGame();
    void skipReady();
    void returnToAttract();
    bool pauseIfActive();
    void togglePause();
    void toggleMute();
    void toggleTheme();
    void toggleTouchPad();
    void setDirection(Direction dir);

    // Fixed-timestep simulation
    void step(double dtMs);

    // Deterministic testing helper
    void forcePlayingState();

    // Audio event drain
    std::vector<AudioEvent> consumeAudioEvents();
    AmbientState ambientState() const;
    int ambientTier() const;

    // Read-only state inspection for renderer & tests
    GameState gameState() const { return gameState_; }
    int score() const { return score_; }
    int highScore() const { return highScore_; }
    int lives() const { return lives_; }
    int garden() const { return garden_; }
    const GardenConfig& gardenConfig() const { return gardenConfig_; }
    int collectiblesRemaining() const { return collectiblesRemaining_; }
    int totalCollectibles() const { return totalGardenCollectibles_; }
    double stillnessTimerMs() const { return stillnessTimerMs_; }
    double clockMs() const { return clockMs_; }
    bool isInitialStart() const { return isInitialStart_; }
    bool isMuted() const { return isMuted_; }
    ThemeMode theme() const { return theme_; }
    bool showTouchPad() const { return showTouchPad_; }
    std::optional<ActiveRelic> activeRelic() const { return activeRelic_; }
    const std::vector<RelicType>& collectedRelics() const { return collectedRelics_; }
    const std::vector<FloatingScore>& floatingScores() const { return floatingScores_; }
    const std::vector<InkRipple>& ripples() const { return ripples_; }
    const std::vector<KintsugiScar>& kintsugiScars() const { return kintsugiScars_; }
    std::optional<SpiritId> capturedSpiritId() const { return capturedSpiritId_; }

    bool isStillnessFlashing() const;
    bool isGardenFlashing() const;

    const InkSpirit& aka() const { return spirits[spiritIndex(SpiritId::Aka)]; }
    const InkSpirit& ai() const { return spirits[spiritIndex(SpiritId::Ai)]; }
    const InkSpirit& odo() const { return spirits[spiritIndex(SpiritId::Odo)]; }
    const InkSpirit& koke() const { return spirits[spiritIndex(SpiritId::Koke)]; }

    InkSpirit& akaMut() { return spirits[spiritIndex(SpiritId::Aka)]; }
    InkSpirit& aiMut() { return spirits[spiritIndex(SpiritId::Ai)]; }
    InkSpirit& odoMut() { return spirits[spiritIndex(SpiritId::Odo)]; }
    InkSpirit& kokeMut() { return spirits[spiritIndex(SpiritId::Koke)]; }

private:
    std::string prefsPath_;
    std::mt19937 rng_;
    std::function<double()> randomFn_;

    GameState gameState_ = GameState::Attract;
    double clockMs_ = 0.0;
    double readyElapsedMs_ = 0.0;
    int score_ = 0;
    int highScore_ = 0;
    int lives_ = INITIAL_LIVES;
    int garden_ = 1;
    bool bonusLanternAwarded_ = false;
    bool isMuted_ = false;
    ThemeMode theme_ = ThemeMode::WashiLight;
    bool showTouchPad_ = true;
    std::vector<RelicType> collectedRelics_;

    GardenConfig gardenConfig_;
    int totalGardenCollectibles_ = 0;
    int collectiblesRemaining_ = 0;
    int collectiblesClearedGarden_ = 0;
    int collectiblesClearedLife_ = 0;
    double inactivityMs_ = 0.0;
    double stateTimerMs_ = 0.0;
    bool isInitialStart_ = true;
    bool shatterSoundPlayed_ = false;

    std::size_t waveIndex_ = 0;
    double waveElapsedMs_ = 0.0;
    SpiritMode globalWaveMode_ = SpiritMode::Patrol;
    double stillnessTimerMs_ = 0.0;
    int captureCombo_ = 0;
    std::optional<SpiritId> capturedSpiritId_;

    std::optional<ActiveRelic> activeRelic_;
    std::size_t relicsSpawnedThisGarden_ = 0;
    std::vector<FloatingScore> floatingScores_;
    std::vector<InkRipple> ripples_;
    std::vector<KintsugiScar> kintsugiScars_;
    std::vector<AudioEvent> audioEvents_;
    int nextFloatingId_ = 1;
    int dewdropPitchStep_ = 0;
    uint32_t scarSeedCounter_ = 1;

    void loadPrefs();
    void savePrefs() const;
    void pushAudio(AudioCue cue, int param = 0);

    void updatePlaying(double dtMs);
    void updateWaveSchedule(double dtMs);
    void updateSanctuaryLaunches(double dtMs);
    int computeAlertTier() const;
    void handleCollectiblePickup();
    void activateStillness();
    void handleRelicCollision();
    void handleSpiritCollisions();
    void updateShattered(double dtMs);
    void updateGardenClear(double dtMs);
    void updatePatinaAndEffects(double dtMs);
    void addScore(int points);
    void spawnFloatingScore(double x, double y, const std::string& text, bool isRelic);
    void spawnRipple(double x, double y, double maxRadiusTiles, double durationMs, bool isGold);
    void addKintsugiScarsNear(TileCoord origin, int maxScars);

    void resetGardenGrid();
    void resetEntities();
};

} // namespace kintsugi
