cmake_minimum_required(VERSION 3.22)

# Allow FetchContent third-party dependencies (raylib/glfw) under CMake 4.x
set(CMAKE_POLICY_VERSION_MINIMUM 3.5)

project(kintsugi_labyrinth VERSION 1.0.0 LANGUAGES C CXX)

set(CMAKE_C_STANDARD 11)
set(CMAKE_C_STANDARD_REQUIRED ON)
set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

option(KINTSUGI_BUILD_TESTS "Build standalone C++17 core unit tests" ON)

# ---- Core simulation library (zero raylib dependency for fast headless testing) ----
add_library(kintsugi_core STATIC
    src/core/MapData.cpp
    src/core/SpiritAI.cpp
    src/core/Traveler.cpp
    src/core/InkSpirit.cpp
    src/core/GameEngine.cpp
)

target_include_directories(kintsugi_core PUBLIC
    ${CMAKE_CURRENT_SOURCE_DIR}/src
)

if (MSVC)
    target_compile_options(kintsugi_core PRIVATE /W4)
else()
    target_compile_options(kintsugi_core PRIVATE -Wall -Wextra -Wpedantic)
endif()

# ---- Fetch raylib 5.5 ----
include(FetchContent)
set(BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)
set(BUILD_GAMES OFF CACHE BOOL "" FORCE)
set(BUILD_SHARED_LIBS OFF CACHE BOOL "" FORCE)

if (ANDROID)
    set(PLATFORM "Android" CACHE STRING "" FORCE)
    set(OPENGL_VERSION "ES 2.0" CACHE STRING "" FORCE)
else()
    set(PLATFORM "Desktop" CACHE STRING "" FORCE)
    # OpenGL 1.1 guarantees compatibility across all Windows GPUs,
    # including Microsoft Basic Display Adapter, as well as modern drivers.
    set(OPENGL_VERSION "1.1" CACHE STRING "" FORCE)
endif()

FetchContent_Declare(
    raylib
    URL https://github.com/raysan5/raylib/archive/refs/tags/5.5.tar.gz
    DOWNLOAD_EXTRACT_TIMESTAMP TRUE
    PATCH_COMMAND ${CMAKE_COMMAND}
        -DWGL_FILE=<SOURCE_DIR>/src/external/glfw/src/wgl_context.c
        -P ${CMAKE_CURRENT_SOURCE_DIR}/cmake/patch_glfw_wgl.cmake
)
FetchContent_MakeAvailable(raylib)

# ---- Game sources (renderer + audio + main) ----
set(KINTSUGI_APP_SOURCES
    src/main.cpp
    src/render/WabiRenderer.cpp
    src/audio/WabiAudio.cpp
)

if (ANDROID)
    # Build libmain.so for Android NativeActivity (raylib compiles android_native_app_glue.c)
    add_library(main SHARED ${KINTSUGI_APP_SOURCES})
    target_include_directories(main PRIVATE
        ${CMAKE_CURRENT_SOURCE_DIR}/src
    )
    target_link_libraries(main PRIVATE
        kintsugi_core
        raylib
        android
        log
        EGL
        GLESv2
        OpenSLES
        m
    )
    # Export ANativeActivity_onCreate symbol for NativeActivity
    set(CMAKE_SHARED_LINKER_FLAGS "${CMAKE_SHARED_LINKER_FLAGS} -u ANativeActivity_onCreate")
else()
    add_executable(kintsugi_labyrinth ${KINTSUGI_APP_SOURCES})
    target_include_directories(kintsugi_labyrinth PRIVATE
        ${CMAKE_CURRENT_SOURCE_DIR}/src
    )
    target_link_libraries(kintsugi_labyrinth PRIVATE
        kintsugi_core
        raylib
    )
    if (WIN32 AND NOT MSVC)
        target_link_libraries(kintsugi_labyrinth PRIVATE
            winmm
            gdi32
            opengl32
        )
        # Bundle GCC/C++/winpthread runtimes statically so the .exe runs without MinGW on PATH
        target_link_options(kintsugi_labyrinth PRIVATE -static)
    endif()
endif()

# ---- Unit tests (desktop) ----
if (KINTSUGI_BUILD_TESTS AND NOT ANDROID)
    enable_testing()
    add_executable(kintsugi_tests
        tests/core_tests.cpp
    )
    target_link_libraries(kintsugi_tests PRIVATE kintsugi_core)
    if (WIN32 AND NOT MSVC)
        target_link_options(kintsugi_tests PRIVATE -static)
    endif()
    add_test(NAME kintsugi_core_tests COMMAND kintsugi_tests)
endif()
