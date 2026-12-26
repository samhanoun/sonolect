# Builds whisper.cpp as a part of something else. On its own it writes files into
# its source, and calls its version after the Git commit of the folder it is in,
# which here is a commit of Sonolect.
cmake_minimum_required(VERSION 3.19)
project(sonolect-speech-engine C CXX)

set(WHISPER_BUILD_IS_DEV OFF CACHE BOOL "" FORCE)
set(GIT_EXE "" CACHE STRING "" FORCE)
set(GGML_BUILD_COMMIT "96ec4d98")

add_subdirectory(whisper.cpp)
