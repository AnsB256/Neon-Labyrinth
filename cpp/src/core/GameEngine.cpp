#include "GameEngine.hpp"

#include <algorithm>
#include <cmath>
#include <fstream>
#include <sstream>

namespace kintsugi {

GameEngine::GameEngine(std::string prefsPath, std::function<double()> randomFn)
    : spirits{
          InkSpirit(SpiritId::Aka),
          InkSpirit(SpiritId::Ai),
          InkSpirit(SpiritId::Odo),
          InkSpirit(SpiritId::Koke)
      },
      prefsPath_(std::move(prefsPath)),
      rng_(std::random_device{}()),
      gardenConfig_(getGardenConfig(1)) {
    if (randomFn) {
        randomFn_ = std::move(randomFn);
    } else {
        randomFn_ = [this]() {
            std::uniform_real_distribution<double> dist(0.0, 1.0);
            return dist(rng_);
        };
    }

    loadPrefs();
    resetGardenGrid();
    resetEntities();
}

void GameEngine::loadPrefs() {
    if (prefsPath_.empty()) return;
    std::ifstream in(prefsPath_);
    if (!in.is_open()) return;

    std::string line;
    while (std::getline(in, line)) {
        const auto pos = line.find('=');
        if (pos == std::string::npos) continue;
        const std::string key = line.substr(0, pos);
        const std::string val = line.substr(pos + 1);
        try {
            if (key == "highScore") {
                highScore_ = std::max(0, std::stoi(val));
            } else if (key == "isMuted") {
                isMuted_ = (val == "1" || val == "true");
            } else if (key == "theme") {
                theme_ = (val == "dark" || val == "1") ? ThemeMode::SumiDark : ThemeMode::WashiLight;
            } else if (key == "showTouchPad") {
                showTouchPad_ = (val == "1" || val == "true");
            }
        } catch (...) {
            // Ignore malformed preference lines gracefully
        }
    }
}

void GameEngine::savePrefs() const {
    if (prefsPath_.empty()) return;
    std::ofstream out(prefsPath_, std::ios::trunc);
    if (!out.is_open()) return;
    out << "highScore=" << highScore_ << "\n";
    out << "isMuted=" << (isMuted_ ? 1 : 0) << "\n";
    out << "theme=" << (theme_ == ThemeMode::SumiDark ? "dark" : "light") << "\n";
    out << "showTouchPad=" << (showTouchPad_ ? 1 : 0) << "\n";
}

void GameEngine::pushAudio(AudioCue cue, int param) {
    audioEvents_.push_back(AudioEvent{cue, param});
}

std::vector<AudioEvent> GameEngine::consumeAudioEvents() {
    std::vector<AudioEvent> out;
    out.swap(audioEvents_);
    return out;
}

AmbientState GameEngine::ambientState() const {
    if (gameState_ != GameState::Playing) {
        return AmbientState::None;
    }
    for (const auto& s : spirits) {
        if (s.mode == SpiritMode::Returning) {
            return AmbientState::Returning;
        }
    }
    if (stillnessTimerMs_ > 0.0) {
        return AmbientState::Stillness;
    }
    return AmbientState::Calm;
}

int GameEngine::ambientTier() const {
    if (totalGardenCollectibles_ <= 0) return 0;
    const double ratio = static_cast<double>(collectiblesRemaining_) / static_cast<double>(totalGardenCollectibles_);
    if (ratio <= 0.20) return 3;
    if (ratio <= 0.45) return 2;
    if (ratio <= 0.72) return 1;
    return 0;
}

void GameEngine::startNewGame() {
    score_ = 0;
    lives_ = INITIAL_LIVES;
    garden_ = 1;
    bonusLanternAwarded_ = false;
    collectedRelics_.clear();
    kintsugiScars_.clear();
    ripples_.clear();
    gardenConfig_ = getGardenConfig(1);
    resetGardenGrid();
    resetEntities();
    isInitialStart_ = true;
    readyElapsedMs_ = 0.0;
    gameState_ = GameState::Ready;
    stateTimerMs_ = READY_FIRST_MS;
    pushAudio(AudioCue::GardenBoot);
}

void GameEngine::skipReady() {
    if (gameState_ != GameState::Ready) return;
    if (readyElapsedMs_ < 220.0) return;
    isInitialStart_ = false;
    stateTimerMs_ = 0.0;
    gameState_ = GameState::Playing;
}

void GameEngine::returnToAttract() {
    garden_ = 1;
    gardenConfig_ = getGardenConfig(1);
    kintsugiScars_.clear();
    ripples_.clear();
    resetGardenGrid();
    resetEntities();
    gameState_ = GameState::Attract;
}

bool GameEngine::pauseIfActive() {
    if (gameState_ == GameState::Playing ||
        gameState_ == GameState::Ready ||
        gameState_ == GameState::CaptureFreeze) {
        capturedSpiritId_.reset();
        gameState_ = GameState::Paused;
        return true;
    }
    return false;
}

void GameEngine::togglePause() {
    if (gameState_ == GameState::Playing ||
        gameState_ == GameState::Ready ||
        gameState_ == GameState::CaptureFreeze) {
        pauseIfActive();
    } else if (gameState_ == GameState::Paused) {
        gameState_ = GameState::Playing;
    }
}

void GameEngine::toggleMute() {
    isMuted_ = !isMuted_;
    savePrefs();
}

void GameEngine::toggleTheme() {
    theme_ = (theme_ == ThemeMode::WashiLight) ? ThemeMode::SumiDark : ThemeMode::WashiLight;
    savePrefs();
}

void GameEngine::toggleTouchPad() {
    showTouchPad_ = !showTouchPad_;
    savePrefs();
}

void GameEngine::setDirection(Direction dir) {
    if (gameState_ == GameState::Playing ||
        gameState_ == GameState::Ready ||
        gameState_ == GameState::CaptureFreeze) {
        traveler.queueDirection(dir);
    }
}

void GameEngine::forcePlayingState() {
    gameState_ = GameState::Playing;
    isInitialStart_ = false;
    stateTimerMs_ = 0.0;
}

void GameEngine::step(double dtMs) {
    clockMs_ += dtMs;
    updatePatinaAndEffects(dtMs);

    switch (gameState_) {
        case GameState::Attract:
        case GameState::Paused:
        case GameState::GameOver:
            return;

        case GameState::Ready:
            readyElapsedMs_ += dtMs;
            stateTimerMs_ -= dtMs;
            if (stateTimerMs_ <= 0.0) {
                isInitialStart_ = false;
                gameState_ = GameState::Playing;
            }
            return;

        case GameState::CaptureFreeze:
            stateTimerMs_ -= dtMs;
            if (stateTimerMs_ <= 0.0) {
                capturedSpiritId_.reset();
                gameState_ = GameState::Playing;
            }
            return;

        case GameState::Shattered:
            updateShattered(dtMs);
            return;

        case GameState::GardenClear:
            updateGardenClear(dtMs);
            return;

        case GameState::Playing:
            updatePlaying(dtMs);
            return;
    }
}

void GameEngine::updatePlaying(double dtMs) {
    if (stillnessTimerMs_ > 0.0) {
        stillnessTimerMs_ = std::max(0.0, stillnessTimerMs_ - dtMs);
        if (stillnessTimerMs_ == 0.0) {
            for (auto& spirit : spirits) {
                spirit.endStillness(globalWaveMode_);
            }
        }
    } else {
        updateWaveSchedule(dtMs);
    }

    if (activeRelic_.has_value()) {
        activeRelic_->remainingMs -= dtMs;
        if (activeRelic_->remainingMs <= 0.0) {
            activeRelic_.reset();
        }
    }

    updateSanctuaryLaunches(dtMs);

    const double playerSpeed =
        (stillnessTimerMs_ > 0.0) ? gardenConfig_.playerStillnessSpeed : gardenConfig_.playerSpeed;
    traveler.update(dtMs, playerSpeed, grid);

    // Wabi-Sabi Path Patina: leave a soft fading wash on visited corridor tiles
    const TileCoord pTile = traveler.getTile();
    if (pTile.row >= 0 && pTile.row < GRID_ROWS && pTile.col >= 0 && pTile.col < GRID_COLS) {
        auto& cellPatina = patina[static_cast<std::size_t>(pTile.row)][static_cast<std::size_t>(pTile.col)];
        cellPatina = std::min(1.0f, cellPatina + static_cast<float>(dtMs * 0.0022));
    }

    handleCollectiblePickup();
    if (gameState_ != GameState::Playing) {
        return;
    }

    handleRelicCollision();

    const TileCoord playerTile = traveler.getTile();
    const TileCoord akaTile = aka().getTile();
    const int alertTier = computeAlertTier();

    for (auto& spirit : spirits) {
        spirit.update({
            dtMs,
            grid,
            gardenConfig_,
            globalWaveMode_,
            playerTile,
            traveler.facingDir,
            akaTile,
            alertTier,
            randomFn_
        });
    }

    handleSpiritCollisions();
}

void GameEngine::updateWaveSchedule(double dtMs) {
    if (waveIndex_ >= gardenConfig_.waveSchedule.size()) return;
    const WavePhase& phase = gardenConfig_.waveSchedule[waveIndex_];
    if (phase.infinite) return;

    waveElapsedMs_ += dtMs;
    if (waveElapsedMs_ >= phase.durationMs) {
        waveElapsedMs_ -= phase.durationMs;
        waveIndex_ = std::min(waveIndex_ + 1, gardenConfig_.waveSchedule.size() - 1);
        const WavePhase& nextPhase = gardenConfig_.waveSchedule[waveIndex_];
        if (nextPhase.mode != globalWaveMode_) {
            globalWaveMode_ = nextPhase.mode;
            for (auto& spirit : spirits) {
                spirit.setGlobalWaveMode(globalWaveMode_, true);
            }
        }
    }
}

void GameEngine::updateSanctuaryLaunches(double dtMs) {
    if (aiMut().sanctuaryState == SanctuaryState::Docked) {
        aiMut().launchFromSanctuary();
    }
    if (odoMut().sanctuaryState == SanctuaryState::Docked &&
        collectiblesClearedLife_ >= gardenConfig_.releaseLimitOdo) {
        odoMut().launchFromSanctuary();
    }
    if (kokeMut().sanctuaryState == SanctuaryState::Docked &&
        collectiblesClearedLife_ >= gardenConfig_.releaseLimitKoke) {
        kokeMut().launchFromSanctuary();
    }

    const bool anyDocked =
        ai().sanctuaryState == SanctuaryState::Docked ||
        odo().sanctuaryState == SanctuaryState::Docked ||
        koke().sanctuaryState == SanctuaryState::Docked;

    if (anyDocked) {
        inactivityMs_ += dtMs;
        if (inactivityMs_ >= gardenConfig_.inactivityLaunchMs) {
            inactivityMs_ = 0.0;
            if (aiMut().sanctuaryState == SanctuaryState::Docked) {
                aiMut().launchFromSanctuary();
            } else if (odoMut().sanctuaryState == SanctuaryState::Docked) {
                odoMut().launchFromSanctuary();
            } else if (kokeMut().sanctuaryState == SanctuaryState::Docked) {
                kokeMut().launchFromSanctuary();
            }
        }
    }
}

int GameEngine::computeAlertTier() const {
    if (koke().sanctuaryState == SanctuaryState::Docked) {
        return 0;
    }
    if (collectiblesRemaining_ <= gardenConfig_.alert2Remaining) {
        return 2;
    }
    if (collectiblesRemaining_ <= gardenConfig_.alert1Remaining) {
        return 1;
    }
    return 0;
}

void GameEngine::handleCollectiblePickup() {
    const TileCoord tile = traveler.getTile();
    if (tile.row < 0 || tile.row >= GRID_ROWS || tile.col < 0 || tile.col >= GRID_COLS) return;

    TileType& cell = grid[static_cast<std::size_t>(tile.row)][static_cast<std::size_t>(tile.col)];
    if (cell != TileType::Dewdrop && cell != TileType::EmberSeal) {
        return;
    }

    const bool isEmber = (cell == TileType::EmberSeal);
    cell = TileType::Empty;
    collectiblesRemaining_--;
    collectiblesClearedGarden_++;
    collectiblesClearedLife_++;
    inactivityMs_ = 0.0;

    if (!isEmber) {
        addScore(SCORE_DEWDROP);
        traveler.addPickupPause(1);
        pushAudio(AudioCue::DewdropPickup, dewdropPitchStep_++);
        spawnRipple(tile.col + 0.5, tile.row + 0.5, 0.72, 420.0, false);
    } else {
        addScore(SCORE_EMBER_SEAL);
        traveler.addPickupPause(2);
        pushAudio(AudioCue::StillnessStart);
        spawnRipple(tile.col + 0.5, tile.row + 0.5, 2.2, 820.0, true);
        activateStillness();
    }

    if (relicsSpawnedThisGarden_ < RELIC_SPAWN_PROGRESS.size() && totalGardenCollectibles_ > 0) {
        const double threshold = RELIC_SPAWN_PROGRESS[relicsSpawnedThisGarden_];
        const double progress = static_cast<double>(collectiblesClearedGarden_) /
                                static_cast<double>(totalGardenCollectibles_);
        if (progress >= threshold) {
            relicsSpawnedThisGarden_++;
            activeRelic_ = ActiveRelic{
                gardenConfig_.relic.type,
                gardenConfig_.relic.points,
                RELIC_SPAWN_TILE.col,
                RELIC_SPAWN_TILE.row,
                RELIC_DURATION_MS
            };
        }
    }

    if (collectiblesRemaining_ <= 0) {
        activeRelic_.reset();
        stillnessTimerMs_ = 0.0;
        gameState_ = GameState::GardenClear;
        stateTimerMs_ = GARDEN_CLEAR_PAUSE_MS + GARDEN_CLEAR_FLASH_MS;
        addKintsugiScarsNear(tile, 5);
        pushAudio(AudioCue::GardenClear);
    }
}

void GameEngine::activateStillness() {
    captureCombo_ = 0;
    stillnessTimerMs_ = gardenConfig_.stillnessDurationMs;
    for (auto& spirit : spirits) {
        spirit.triggerStillness(gardenConfig_.stillnessDurationMs);
    }
}

void GameEngine::handleRelicCollision() {
    if (!activeRelic_.has_value()) return;
    const double rx = activeRelic_->col + 0.5;
    const double ry = activeRelic_->row + 0.5;
    if (std::hypot(traveler.x - rx, traveler.y - ry) <= 0.65) {
        const ActiveRelic relic = *activeRelic_;
        activeRelic_.reset();
        if (collectedRelics_.size() >= 6) {
            collectedRelics_.erase(collectedRelics_.begin());
        }
        collectedRelics_.push_back(relic.type);
        addScore(relic.points);
        spawnFloatingScore(rx, ry, std::to_string(relic.points), true);
        spawnRipple(rx, ry, 1.5, 680.0, true);
        pushAudio(AudioCue::RelicPickup);
    }
}

void GameEngine::handleSpiritCollisions() {
    for (auto& spirit : spirits) {
        if (spirit.sanctuaryState != SanctuaryState::Active) continue;
        if (spirit.mode == SpiritMode::Returning) continue;

        double dx = std::abs(traveler.x - spirit.x);
        if (dx > GRID_COLS / 2.0) {
            dx = GRID_COLS - dx;
        }
        const double dy = std::abs(traveler.y - spirit.y);

        if (std::hypot(dx, dy) < 0.62) {
            if (spirit.mode == SpiritMode::Stillness) {
                spirit.markCalmed();
                const std::size_t comboIdx =
                    std::min(static_cast<std::size_t>(captureCombo_), SPIRIT_COMBO_SCORES.size() - 1);
                const int points = SPIRIT_COMBO_SCORES[comboIdx];
                captureCombo_++;
                addScore(points);
                capturedSpiritId_ = spirit.id;
                spawnFloatingScore(spirit.x, spirit.y, std::to_string(points), false);
                spawnRipple(spirit.x, spirit.y, 1.85, 760.0, true);
                pushAudio(AudioCue::SpiritCalmed, static_cast<int>(comboIdx));
                gameState_ = GameState::CaptureFreeze;
                stateTimerMs_ = CAPTURE_FREEZE_MS;
                return;
            } else {
                stillnessTimerMs_ = 0.0;
                shatterSoundPlayed_ = false;
                traveler.shatterProgress = 0.0;
                // Wabi-Sabi Kintsugi: crack nearby stone walls and mend them with gold
                addKintsugiScarsNear(traveler.getTile(), 4);
                spawnRipple(traveler.x, traveler.y, 2.0, 900.0, true);
                gameState_ = GameState::Shattered;
                stateTimerMs_ = SHATTER_PAUSE_MS + SHATTER_ANIM_MS;
                return;
            }
        }
    }
}

void GameEngine::updateShattered(double dtMs) {
    stateTimerMs_ -= dtMs;
    const double elapsed = (SHATTER_PAUSE_MS + SHATTER_ANIM_MS) - stateTimerMs_;

    if (elapsed >= SHATTER_PAUSE_MS) {
        if (!shatterSoundPlayed_) {
            shatterSoundPlayed_ = true;
            pushAudio(AudioCue::LanternShatter);
        }
        traveler.shatterProgress = std::clamp((elapsed - SHATTER_PAUSE_MS) / SHATTER_ANIM_MS, 0.0, 1.0);
    }

    if (stateTimerMs_ <= 0.0) {
        lives_--;
        if (lives_ <= 0) {
            lives_ = 0;
            gameState_ = GameState::GameOver;
        } else {
            collectiblesClearedLife_ = 0;
            inactivityMs_ = 0.0;
            activeRelic_.reset();
            resetEntities();
            readyElapsedMs_ = 0.0;
            gameState_ = GameState::Ready;
            stateTimerMs_ = READY_RETRY_MS;
        }
    }
}

void GameEngine::updateGardenClear(double dtMs) {
    stateTimerMs_ -= dtMs;
    if (stateTimerMs_ <= 0.0) {
        garden_++;
        gardenConfig_ = getGardenConfig(garden_);
        kintsugiScars_.clear();
        resetGardenGrid();
        resetEntities();
        // Carry one celebratory golden scar into the new garden's sanctuary border
        addKintsugiScarsNear(SANCTUARY_EXIT_TILE, 2);
        readyElapsedMs_ = 0.0;
        gameState_ = GameState::Ready;
        stateTimerMs_ = READY_RETRY_MS;
    }
}

void GameEngine::updatePatinaAndEffects(double dtMs) {
    // Gentle impermanent patina fade over ~18 seconds
    const float decay = static_cast<float>(dtMs / 18000.0);
    for (auto& row : patina) {
        for (float& cell : row) {
            if (cell > 0.0f) {
                cell = std::max(0.0f, cell - decay);
            }
        }
    }

    // Floating scores
    for (auto it = floatingScores_.begin(); it != floatingScores_.end();) {
        it->remainingMs -= dtMs;
        if (it->remainingMs <= 0.0) {
            it = floatingScores_.erase(it);
        } else {
            ++it;
        }
    }

    // Expanding ink/gold ripples
    for (auto it = ripples_.begin(); it != ripples_.end();) {
        it->ageMs += dtMs;
        if (it->ageMs >= it->durationMs) {
            it = ripples_.erase(it);
        } else {
            ++it;
        }
    }

    // Kintsugi golden vein bloom timer
    for (auto& scar : kintsugiScars_) {
        if (scar.ageMs < 700.0) {
            scar.ageMs = std::min(700.0, scar.ageMs + dtMs);
        }
    }
}

void GameEngine::addScore(int points) {
    score_ += points;
    if (!bonusLanternAwarded_ && score_ >= BONUS_LANTERN_SCORE) {
        bonusLanternAwarded_ = true;
        lives_++;
        pushAudio(AudioCue::BonusLantern);
    }
    if (score_ > highScore_) {
        highScore_ = score_;
        savePrefs();
    }
}

void GameEngine::spawnFloatingScore(double x, double y, const std::string& text, bool isRelic) {
    floatingScores_.push_back(FloatingScore{
        nextFloatingId_++,
        x,
        y,
        text,
        isRelic,
        FLOATING_SCORE_MS,
        FLOATING_SCORE_MS
    });
}

void GameEngine::spawnRipple(double x, double y, double maxRadiusTiles, double durationMs, bool isGold) {
    if (ripples_.size() >= 24) {
        ripples_.erase(ripples_.begin());
    }
    ripples_.push_back(InkRipple{x, y, 0.0, durationMs, maxRadiusTiles, isGold});
}

void GameEngine::addKintsugiScarsNear(TileCoord origin, int maxScars) {
    std::vector<TileCoord> candidates;
    for (int dr = -3; dr <= 3; ++dr) {
        for (int dc = -3; dc <= 3; ++dc) {
            const int r = origin.row + dr;
            const int c = origin.col + dc;
            if (r < 0 || r >= GRID_ROWS || c < 0 || c >= GRID_COLS) continue;
            if (grid[static_cast<std::size_t>(r)][static_cast<std::size_t>(c)] != TileType::Wall) continue;

            const bool alreadyScarred = std::any_of(
                kintsugiScars_.begin(),
                kintsugiScars_.end(),
                [c, r](const KintsugiScar& s) { return s.col == c && s.row == r; }
            );
            if (!alreadyScarred) {
                candidates.push_back(TileCoord{c, r});
            }
        }
    }

    std::sort(candidates.begin(), candidates.end(), [origin](TileCoord a, TileCoord b) {
        const int da = (a.col - origin.col) * (a.col - origin.col) + (a.row - origin.row) * (a.row - origin.row);
        const int db = (b.col - origin.col) * (b.col - origin.col) + (b.row - origin.row) * (b.row - origin.row);
        if (da != db) return da < db;
        if (a.row != b.row) return a.row < b.row;
        return a.col < b.col;
    });

    int added = 0;
    for (const auto& wallTile : candidates) {
        if (added >= maxScars) break;
        if (kintsugiScars_.size() >= 36) break;
        const uint32_t seed =
            static_cast<uint32_t>(wallTile.col * 73856093u ^ wallTile.row * 19349663u ^ (scarSeedCounter_++ * 83492791u));
        kintsugiScars_.push_back(KintsugiScar{wallTile.col, wallTile.row, seed, 0.0});
        added++;
    }
}

void GameEngine::resetGardenGrid() {
    grid = createGardenGrid(gardenConfig_.layoutIndex);
    for (auto& row : patina) {
        row.fill(0.0f);
    }
    const CollectibleCounts counts = countCollectibles(grid);
    totalGardenCollectibles_ = counts.total;
    collectiblesRemaining_ = counts.total;
    collectiblesClearedGarden_ = 0;
    collectiblesClearedLife_ = 0;
    relicsSpawnedThisGarden_ = 0;
    activeRelic_.reset();
    inactivityMs_ = 0.0;
}

void GameEngine::resetEntities() {
    traveler.reset();
    waveIndex_ = 0;
    waveElapsedMs_ = 0.0;
    globalWaveMode_ = gardenConfig_.waveSchedule.empty()
        ? SpiritMode::Patrol
        : gardenConfig_.waveSchedule.front().mode;
    stillnessTimerMs_ = 0.0;
    captureCombo_ = 0;
    capturedSpiritId_.reset();
    floatingScores_.clear();

    for (auto& spirit : spirits) {
        spirit.reset(globalWaveMode_);
    }
}

bool GameEngine::isStillnessFlashing() const {
    if (stillnessTimerMs_ <= 0.0) return false;
    const double flashWindowMs = gardenConfig_.stillnessFlashes * 260.0;
    if (stillnessTimerMs_ > flashWindowMs) return false;
    return (static_cast<int>(stillnessTimerMs_ / 130.0) % 2) == 0;
}

bool GameEngine::isGardenFlashing() const {
    if (gameState_ != GameState::GardenClear) return false;
    if (stateTimerMs_ > GARDEN_CLEAR_FLASH_MS) return false;
    return (static_cast<int>(stateTimerMs_ / 220.0) % 2) == 0;
}

} // namespace kintsugi
