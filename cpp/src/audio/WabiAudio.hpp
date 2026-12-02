#pragma once

#include "core/Types.hpp"
#include "raylib.h"

#include <array>
#include <vector>

namespace kintsugi {

/**
 * Procedural Wabi-Sabi acoustic synthesizer built on raylib's audio backend.
 * Generates 44.1 kHz 16-bit PCM waves in memory (zero external WAV assets):
 * - Japanese Yo/In-sen pentatonic plucked koto chimes
 * - Warm bronze singing-bowl Stillness resonance
 * - Crisp bamboo wind-chime relics & ceramic fracture cues
 */
class WabiAudio {
public:
    WabiAudio() = default;
    ~WabiAudio();

    WabiAudio(const WabiAudio&) = delete;
    WabiAudio& operator=(const WabiAudio&) = delete;

    void init(bool initialMuted);
    void shutdown();

    void setMuted(bool muted);
    void playEvents(const std::vector<AudioEvent>& events);
    void updateAmbient(AmbientState state, int tier);

private:
    bool initialized_ = false;
    bool muted_ = false;

    std::array<Sound, 8> dewdropNotes_{};
    std::array<Sound, 4> spiritCalmedNotes_{};
    Sound gardenBoot_{};
    Sound stillnessStart_{};
    Sound relicPickup_{};
    Sound lanternShatter_{};
    Sound gardenClear_{};
    Sound bonusLantern_{};
    Sound stillnessBowlLoop_{};

    bool bowlPlaying_ = false;

    static Sound buildPluckedNote(float freqHz, float durationSec, float volume, float brightness);
    static Sound buildArpeggio(const std::vector<float>& freqs, float stepSec, float noteDurSec, float volume);
    static Sound buildSingingBowl(float freqHz, float durationSec, float volume);
    static Sound buildShatterSound();
    static Sound buildWaveToSound(const std::vector<int16_t>& samples, int sampleRate);
};

} // namespace kintsugi
