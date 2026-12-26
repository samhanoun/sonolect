# Changes whisper.cpp's build on Windows. CMake includes this file at the end of
# each project() call, see CMAKE_PROJECT_INCLUDE in .cargo/config.toml. Other
# compilers keep their settings.

# Optimization. With a Visual Studio generator, the `cmake` crate replaces the
# flags CMake would use for a build type (CMAKE_CXX_FLAGS_RELEASE and so on) to
# choose the runtime library, and leaves the optimization flags out. The speech
# engine was then built with no /O2 and with assertions on, and took 10 to 15
# times as long: about 15 s for a 3 s phrase with the Base model, instead of
# 0.3 s.
if(MSVC)
  foreach(sonolect_lang C CXX)
    # whisper-rs-sys always builds Release. Other crates that use CMake follow
    # the build of the app.
    foreach(sonolect_type RELEASE RELWITHDEBINFO)
      set(sonolect_flags "CMAKE_${sonolect_lang}_FLAGS_${sonolect_type}")
      if(NOT "${${sonolect_flags}}" MATCHES "[/-]O[12x]")
        set(${sonolect_flags} "${${sonolect_flags}} /O2 /Ob2 /DNDEBUG")
      endif()
    endforeach()
  endforeach()
endif()

# Path length. The Vulkan backend builds a tool for its shaders many folders
# down, where the paths go over the 260 characters Visual Studio can handle. It
# is built in the temporary folder instead, one folder for each build. `cargo
# clean` leaves it there.
if(MSVC AND GGML_VULKAN)
  string(MD5 sonolect_build "${CMAKE_BINARY_DIR}|${CMAKE_GENERATOR}")
  string(SUBSTRING "${sonolect_build}" 0 8 sonolect_build)
  file(TO_CMAKE_PATH "$ENV{TEMP}" sonolect_temp)
  set_property(DIRECTORY PROPERTY EP_PREFIX
               "${sonolect_temp}/sonolect-vk-${sonolect_build}")
endif()
