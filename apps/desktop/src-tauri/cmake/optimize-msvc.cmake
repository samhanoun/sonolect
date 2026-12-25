# Compiles whisper.cpp with optimization on Windows.
#
# With a Visual Studio generator, the `cmake` crate replaces the flags CMake
# would use for a build type (CMAKE_CXX_FLAGS_RELEASE and so on) to choose the
# runtime library, and leaves the optimization flags out. The speech engine was
# then built with no /O2 and with assertions on, and took 10 to 15 times as
# long: about 15 s for a 3 s phrase with the Base model, instead of 0.3 s.
#
# CMake includes this file at the end of each project() call, see
# CMAKE_PROJECT_INCLUDE in .cargo/config.toml. Other compilers keep their flags.
if(MSVC)
  foreach(sonolect_lang C CXX)
    # whisper-rs-sys always builds Release. In a debug build of the app, the
    # crate replaces the flags of RelWithDebInfo instead.
    foreach(sonolect_type RELEASE RELWITHDEBINFO)
      set(sonolect_flags "CMAKE_${sonolect_lang}_FLAGS_${sonolect_type}")
      if(NOT "${${sonolect_flags}}" MATCHES "[/-]O[12x]")
        set(${sonolect_flags} "${${sonolect_flags}} /O2 /Ob2 /DNDEBUG")
      endif()
    endforeach()
  endforeach()
endif()
