#pragma once

#include "core/Types.hpp"
#include "raylib.h"

namespace kintsugi {

struct WabiPalette {
    Color paperBg;         // Outer canvas / washi paper
    Color mazeFloor;       // Subtle courtyard floor tone
    Color paperFiber;      // Faint organic paper fibers
    Color sandLine;        // Subtle raked zen sand grooves
    Color wallFill;        // Weathered stone block interior
    Color wallInk;         // Hand-brushed sumi-ink wall stroke
    Color wallInkSoft;     // Secondary soft ink edge
    Color wallFlash;       // Celebratory golden stone wash
    Color sanctuaryGate;   // Quiet cedar/gold sanctuary threshold
    Color kintsugiGold;    // Luminous golden repair lacquer
    Color kintsugiHighlight;
    Color patinaWash;      // Faint impermanent path trace
    Color dewdrop;         // Small ink/stone pebble collectible
    Color emberCore;       // Stillness ember seal
    Color emberHalo;
    Color travelerBody;    // Traveler lantern/stone
    Color travelerInner;
    Color travelerTrail;
    Color spiritAka;       // Vermilion mineral pigment
    Color spiritAi;        // Indigo mineral pigment
    Color spiritOdo;       // Ochre mineral pigment
    Color spiritKoke;      // Moss mineral pigment
    Color stillnessBody;   // Calmed spirit translucent wash
    Color stillnessRing;
    Color stillnessFlash;
    Color inkPrimary;      // Primary HUD text
    Color inkSecondary;    // Subtle secondary labels
    Color inkMuted;        // Hairline rules & hints
    Color sealRed;         // Traditional hanko vermilion stamp
    Color overlayWash;     // Soft translucent paper veil for modals
};

inline WabiPalette getWabiPalette(ThemeMode mode) {
    if (mode == ThemeMode::SumiDark) {
        // Sumi-e Dusk: charcoal ink paper, pale limestone strokes, warm kintsugi gold
        return WabiPalette{
            Color{23, 22, 20, 255},     // paperBg (#171614)
            Color{28, 26, 23, 255},     // mazeFloor
            Color{215, 206, 190, 14},   // paperFiber
            Color{165, 155, 140, 20},   // sandLine
            Color{39, 36, 32, 255},     // wallFill
            Color{198, 190, 174, 225},  // wallInk
            Color{140, 132, 118, 120},  // wallInkSoft
            Color{218, 185, 108, 255},  // wallFlash
            Color{202, 162, 88, 210},   // sanctuaryGate
            Color{218, 178, 92, 240},   // kintsugiGold
            Color{245, 226, 170, 235},  // kintsugiHighlight
            Color{190, 174, 144, 34},   // patinaWash
            Color{206, 198, 182, 215},  // dewdrop
            Color{218, 172, 84, 245},   // emberCore
            Color{218, 172, 84, 70},    // emberHalo
            Color{240, 232, 214, 255},  // travelerBody
            Color{218, 172, 84, 255},   // travelerInner
            Color{218, 178, 98, 120},   // travelerTrail
            Color{198, 94, 72, 240},    // spiritAka (muted vermilion)
            Color{98, 132, 166, 240},   // spiritAi (moonlit indigo)
            Color{196, 152, 78, 240},   // spiritOdo (warm ochre)
            Color{122, 152, 116, 240},  // spiritKoke (soft moss)
            Color{116, 124, 136, 205},  // stillnessBody
            Color{218, 178, 92, 210},   // stillnessRing
            Color{235, 226, 208, 235},  // stillnessFlash
            Color{232, 225, 212, 245},  // inkPrimary
            Color{164, 156, 142, 215},  // inkSecondary
            Color{118, 112, 102, 135},  // inkMuted
            Color{184, 74, 56, 230},    // sealRed
            Color{20, 19, 17, 212}      // overlayWash
        };
    }

    // Washi Daylight (Default): warm handmade rice paper, sumi ink, mineral earth pigments, kintsugi gold
    return WabiPalette{
        Color{244, 239, 228, 255},  // paperBg (#F4EFE4)
        Color{240, 234, 221, 255},  // mazeFloor
        Color{120, 108, 92, 22},    // paperFiber
        Color{132, 122, 106, 30},   // sandLine
        Color{228, 220, 204, 255},  // wallFill
        Color{46, 42, 37, 235},     // wallInk (#2E2A25)
        Color{96, 88, 78, 110},     // wallInkSoft
        Color{198, 158, 74, 255},   // wallFlash
        Color{174, 132, 62, 215},   // sanctuaryGate
        Color{196, 152, 62, 245},   // kintsugiGold (#C4983E)
        Color{242, 218, 154, 240},  // kintsugiHighlight
        Color{136, 122, 102, 38},   // patinaWash
        Color{74, 68, 60, 210},     // dewdrop
        Color{188, 138, 52, 245},   // emberCore
        Color{196, 152, 62, 75},    // emberHalo
        Color{44, 40, 35, 255},     // travelerBody (deep brushed ink stone)
        Color{216, 172, 82, 255},   // travelerInner (warm lantern core)
        Color{154, 134, 98, 115},   // travelerTrail
        Color{168, 72, 52, 240},    // spiritAka (terracotta vermilion)
        Color{62, 86, 114, 240},    // spiritAi (natural indigo)
        Color{176, 128, 56, 240},   // spiritOdo (earth ochre)
        Color{88, 112, 84, 240},    // spiritKoke (garden moss)
        Color{146, 152, 156, 205},  // stillnessBody
        Color{194, 150, 62, 220},   // stillnessRing
        Color{248, 244, 234, 240},  // stillnessFlash
        Color{42, 38, 33, 245},     // inkPrimary
        Color{110, 102, 90, 220},   // inkSecondary
        Color{158, 148, 134, 150},  // inkMuted
        Color{166, 62, 48, 235},    // sealRed
        Color{244, 239, 228, 222}   // overlayWash
    };
}

inline Color spiritColor(const WabiPalette& pal, SpiritId id) {
    switch (id) {
        case SpiritId::Aka:  return pal.spiritAka;
        case SpiritId::Ai:   return pal.spiritAi;
        case SpiritId::Odo:  return pal.spiritOdo;
        case SpiritId::Koke: return pal.spiritKoke;
    }
    return pal.spiritAka;
}

} // namespace kintsugi
