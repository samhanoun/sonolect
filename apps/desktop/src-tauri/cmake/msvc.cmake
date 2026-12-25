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

# Two corrections to the Vulkan backend. They change the copy of whisper.cpp that
# whisper-rs-sys makes for the build, not the downloaded crate. The build stops
# when a new version no longer has the text to change: check then whether the
# correction is still needed.
function(sonolect_correct file from to)
  set(path "${CMAKE_SOURCE_DIR}/ggml/src/ggml-vulkan/${file}")
  file(READ "${path}" text)
  string(FIND "${text}" "${to}" corrected)
  if(corrected EQUAL -1)
    string(FIND "${text}" "${from}" found)
    if(found EQUAL -1)
      message(FATAL_ERROR "sonolect: ${file} has changed, see cmake/msvc.cmake")
    endif()
    string(REPLACE "${from}" "${to}" text "${text}")
    file(WRITE "${path}" "${text}")
  endif()
endfunction()
if(MSVC AND GGML_VULKAN)
  # copy_to_quant.comp includes this file twice, which sets the same rounding
  # mode twice. The compiler of recent Vulkan SDKs (seen with 1.4.370) refuses
  # that. Later versions of whisper.cpp no longer have the file.
  sonolect_correct(vulkan-shaders/rte.glsl "#if RTE16"
                   "#if RTE16 && !defined(SONOLECT_RTE)\n#define SONOLECT_RTE")
  # Without any card it supports, the backend takes the first one all the same.
  # Loading a model there then ends the app.
  set(sonolect_other_card
      "devices[i].getProperties().deviceType != vk::PhysicalDeviceType::eCpu")
  sonolect_correct(ggml-vulkan.cpp "if (${sonolect_other_card}) {"
                   "if (${sonolect_other_card} && ggml_vk_device_is_supported(devices[i])) {")
endif()
