if (NOT EXISTS "${WGL_FILE}")
    return()
endif()

file(READ "${WGL_FILE}" CONTENT)

set(OLD_BLOCK "            if (!(pfd.dwFlags & PFD_GENERIC_ACCELERATED) &&\n                (pfd.dwFlags & PFD_GENERIC_FORMAT))\n            {\n                continue;\n            }")
set(NEW_BLOCK "            /* Allow Windows GDI Generic OpenGL 1.1 fallback when no hardware ICD is installed */\n            if (0 && !(pfd.dwFlags & PFD_GENERIC_ACCELERATED) &&\n                (pfd.dwFlags & PFD_GENERIC_FORMAT))\n            {\n                continue;\n            }")

string(FIND "${CONTENT}" "${NEW_BLOCK}" ALREADY_PATCHED)
if (ALREADY_PATCHED EQUAL -1)
    string(REPLACE "${OLD_BLOCK}" "${NEW_BLOCK}" UPDATED "${CONTENT}")
    if (NOT UPDATED STREQUAL CONTENT)
        file(WRITE "${WGL_FILE}" "${UPDATED}")
        message(STATUS "Patched GLFW wgl_context.c to allow software OpenGL 1.1 fallback")
    endif()
endif()
