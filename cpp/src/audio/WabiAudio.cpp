#include "WabiAudio.hpp"

#include <algorithm>
#include <cmath>
#include <cstdint>

namespace kintsugi {

namespace {
constexpr int SAMPLE_RATE = 44100;
constexpr float TWO_PI = 6.28318530717958647692f;

// Japanese Yo pentatonic scale (D5, E5, G5, A5, B5, D6, B5, A5)
constexpr std::array<float, 8> YO_SCALE_HZ = {
    587.33f, 659.25f, 783.99f, 880.00f,
    987.77f, 1174.66f, 987.77f, 880.00f
};

int16_t floatToPcm16(float sample) {
    const float clamped = std::clamp(sample, -0.98f, 0.98f);
    return static_cast<int16_t>(clamped * 32767.0f);
}
} // namespace

WabiAudio::~WabiAudio() {
    shutdown();
}

Sound WabiAudio::buildWaveToSound(const std::vector<int16_t>& samples, int sampleRate) {
    Wave wave{};
    wave.frameCount = static_cast<unsigned int>(samples.size());
    wave.sampleRate = static_cast<unsigned int>(sampleRate);
    wave.sampleSize = 16;
    wave.channels = 1;
    // raylib's LoadSoundFromWave copies data into miniaudio buffer; safe to pass pointer directly
    wave.data = const_cast<int16_t*>(samples.data());
    return LoadSoundFromWave(wave);
}

Sound WabiAudio::buildPluckedNote(float freqHz, float durationSec, float volume, float brightness) {
    const std::size_t count = static_cast<std::size_t>(durationSec * SAMPLE_RATE);
    std::vector<int16_t> pcm(count, 0);

    for (std::size_t i = 0; i < count; ++i) {
        const float t = static_cast<float>(i) / static_cast<float>(SAMPLE_RATE);
        const float attack = std::min(1.0f, t / 0.006f);
        const float env = attack * std::exp(-t * 9.5f);
        const float envHarm = attack * std::exp(-t * 18.0f);

        // Soft koto-like plucked fundamental + gentle 2nd & 3rd harmonics + subtle wood transient
        const float s1 = std::sin(TWO_PI * freqHz * t);
        const float s2 = std::sin(TWO_PI * (freqHz * 2.0f) * t) * 0.28f * brightness;
        const float s3 = std::sin(TWO_PI * (freqHz * 3.0f) * t) * 0.10f * brightness;
        const float woodClick = (t < 0.004f) ? (std::sin(TWO_PI * 1950.0f * t) * (1.0f - t / 0.004f) * 0.12f) : 0.0f;

        const float val = (s1 * env + (s2 + s3) * envHarm + woodClick) * volume;
        pcm[i] = floatToPcm16(val);
    }
    return buildWaveToSound(pcm, SAMPLE_RATE);
}

Sound WabiAudio::buildArpeggio(const std::vector<float>& freqs, float stepSec, float noteDurSec, float volume) {
    const float totalSec = static_cast<float>(freqs.size()) * stepSec + noteDurSec + 0.05f;
    const std::size_t count = static_cast<std::size_t>(totalSec * SAMPLE_RATE);
    std::vector<float> mix(count, 0.0f);

    for (std::size_t n = 0; n < freqs.size(); ++n) {
        const float startSec = static_cast<float>(n) * stepSec;
        const std::size_t startIdx = static_cast<std::size_t>(startSec * SAMPLE_RATE);
        const std::size_t noteSamples = static_cast<std::size_t>(noteDurSec * SAMPLE_RATE);
        const float freq = freqs[n];

        for (std::size_t i = 0; i < noteSamples && (startIdx + i) < count; ++i) {
            const float t = static_cast<float>(i) / static_cast<float>(SAMPLE_RATE);
            const float attack = std::min(1.0f, t / 0.012f);
            const float decay = std::exp(-t * (n + 1 == freqs.size() ? 3.2f : 6.0f));
            const float s = std::sin(TWO_PI * freq * t)
                          + 0.22f * std::sin(TWO_PI * freq * 2.0f * t) * std::exp(-t * 10.0f);
            mix[startIdx + i] += s * attack * decay * volume;
        }
    }

    // Warm low temple-bell drone beneath the arpeggio
    const float bassFreq = freqs.empty() ? 146.83f : freqs.front() * 0.5f;
    for (std::size_t i = 0; i < count; ++i) {
        const float t = static_cast<float>(i) / static_cast<float>(SAMPLE_RATE);
        const float env = std::min(1.0f, t / 0.08f) * std::exp(-t * 2.1f);
        mix[i] += std::sin(TWO_PI * bassFreq * t) * env * (volume * 0.55f);
    }

    std::vector<int16_t> pcm(count, 0);
    for (std::size_t i = 0; i < count; ++i) {
        pcm[i] = floatToPcm16(mix[i]);
    }
    return buildWaveToSound(pcm, SAMPLE_RATE);
}

Sound WabiAudio::buildSingingBowl(float freqHz, float durationSec, float volume) {
    const std::size_t count = static_cast<std::size_t>(durationSec * SAMPLE_RATE);
    std::vector<int16_t> pcm(count, 0);

    for (std::size_t i = 0; i < count; ++i) {
        const float t = static_cast<float>(i) / static_cast<float>(SAMPLE_RATE);
        const float attack = std::min(1.0f, t / 0.06f);
        const float tail = std::min(1.0f, (durationSec - t) / 0.15f);
        const float env = attack * tail * std::exp(-t * 1.15f);

        // Singing bowl subtle shimmer via two closely spaced partials
        const float s1 = std::sin(TWO_PI * freqHz * t);
        const float s2 = std::sin(TWO_PI * (freqHz + 1.8f) * t) * 0.45f;
        const float partial = std::sin(TWO_PI * (freqHz * 2.756f) * t) * 0.14f * std::exp(-t * 2.4f);

        pcm[i] = floatToPcm16((s1 + s2 + partial) * 0.62f * env * volume);
    }
    return buildWaveToSound(pcm, SAMPLE_RATE);
}

Sound WabiAudio::buildShatterSound() {
    const float durationSec = 0.72f;
    const std::size_t count = static_cast<std::size_t>(durationSec * SAMPLE_RATE);
    std::vector<int16_t> pcm(count, 0);

    // Ceramic crack + descending gentle wooden/stone chime
    uint32_t lfsr = 0x5A3C19u;
    for (std::size_t i = 0; i < count; ++i) {
        const float t = static_cast<float>(i) / static_cast<float>(SAMPLE_RATE);
        lfsr = lfsr * 1664525u + 1013904223u;
        const float noise = (static_cast<float>(lfsr & 0xFFFFu) / 32768.0f) - 1.0f;

        const float crack = noise * std::exp(-t * 42.0f) * 0.22f;
        const float dropFreq = 392.0f * std::exp(-t * 1.35f) + 110.0f;
        const float tone = std::sin(TWO_PI * dropFreq * t) * std::exp(-t * 4.2f) * 0.28f;
        const float ring = std::sin(TWO_PI * 1120.0f * t) * std::exp(-t * 16.0f) * 0.10f;

        pcm[i] = floatToPcm16(crack + tone + ring);
    }
    return buildWaveToSound(pcm, SAMPLE_RATE);
}

void WabiAudio::init(bool initialMuted) {
    muted_ = initialMuted;
    if (initialized_) return;

    InitAudioDevice();
    if (!IsAudioDeviceReady()) {
        return;
    }

    for (std::size_t i = 0; i < YO_SCALE_HZ.size(); ++i) {
        dewdropNotes_[i] = buildPluckedNote(YO_SCALE_HZ[i], 0.22f, 0.22f, 0.85f);
    }

    const std::array<float, 4> comboFreqs = {523.25f, 659.25f, 783.99f, 1046.50f};
    for (std::size_t i = 0; i < comboFreqs.size(); ++i) {
        spiritCalmedNotes_[i] = buildSingingBowl(comboFreqs[i], 0.65f, 0.30f);
    }

    gardenBoot_ = buildArpeggio({293.66f, 329.63f, 392.00f, 440.00f, 587.33f}, 0.105f, 0.45f, 0.24f);
    stillnessStart_ = buildSingingBowl(293.66f, 1.35f, 0.34f);
    relicPickup_ = buildArpeggio({783.99f, 987.77f, 1174.66f}, 0.065f, 0.35f, 0.24f);
    lanternShatter_ = buildShatterSound();
    gardenClear_ = buildArpeggio({293.66f, 392.00f, 440.00f, 587.33f, 783.99f}, 0.095f, 0.55f, 0.26f);
    bonusLantern_ = buildArpeggio({440.00f, 587.33f, 783.99f, 880.00f}, 0.085f, 0.48f, 0.26f);
    stillnessBowlLoop_ = buildSingingBowl(220.00f, 2.2f, 0.12f);

    initialized_ = true;
}

void WabiAudio::shutdown() {
    if (!initialized_) return;

    for (auto& s : dewdropNotes_) UnloadSound(s);
    for (auto& s : spiritCalmedNotes_) UnloadSound(s);
    UnloadSound(gardenBoot_);
    UnloadSound(stillnessStart_);
    UnloadSound(relicPickup_);
    UnloadSound(lanternShatter_);
    UnloadSound(gardenClear_);
    UnloadSound(bonusLantern_);
    UnloadSound(stillnessBowlLoop_);

    CloseAudioDevice();
    initialized_ = false;
    bowlPlaying_ = false;
}

void WabiAudio::setMuted(bool muted) {
    muted_ = muted;
    if (muted_ && initialized_ && bowlPlaying_) {
        StopSound(stillnessBowlLoop_);
        bowlPlaying_ = false;
    }
}

void WabiAudio::playEvents(const std::vector<AudioEvent>& events) {
    if (!initialized_ || muted_) return;

    for (const auto& ev : events) {
        switch (ev.cue) {
            case AudioCue::GardenBoot:
                PlaySound(gardenBoot_);
                break;
            case AudioCue::DewdropPickup: {
                const std::size_t idx = static_cast<std::size_t>(ev.param) % dewdropNotes_.size();
                PlaySound(dewdropNotes_[idx]);
                break;
            }
            case AudioCue::StillnessStart:
                PlaySound(stillnessStart_);
                break;
            case AudioCue::RelicPickup:
                PlaySound(relicPickup_);
                break;
            case AudioCue::SpiritCalmed: {
                const std::size_t idx = std::min(static_cast<std::size_t>(ev.param), spiritCalmedNotes_.size() - 1);
                PlaySound(spiritCalmedNotes_[idx]);
                break;
            }
            case AudioCue::LanternShatter:
                PlaySound(lanternShatter_);
                break;
            case AudioCue::GardenClear:
                PlaySound(gardenClear_);
                break;
            case AudioCue::BonusLantern:
                PlaySound(bonusLantern_);
                break;
        }
    }
}

void WabiAudio::updateAmbient(AmbientState state, int /*tier*/) {
    if (!initialized_) return;

    if (muted_ || state != AmbientState::Stillness) {
        if (bowlPlaying_) {
            StopSound(stillnessBowlLoop_);
            bowlPlaying_ = false;
        }
        return;
    }

    if (!IsSoundPlaying(stillnessBowlLoop_)) {
        PlaySound(stillnessBowlLoop_);
        bowlPlaying_ = true;
    }
}

} // namespace kintsugi
