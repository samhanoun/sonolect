//! Builds whisper.cpp and the Rust side of its headers. After the build script
//! of whisper-rs-sys 0.15.0, without the parts that Sonolect does not build.
use std::{env, io, path::Path, path::PathBuf};

/// Settings of the release build and CI, which come as environment variables.
const SETTINGS: [&str; 11] = [
    "CMAKE_PROJECT_INCLUDE",
    "GGML_AVX",
    "GGML_AVX2",
    "GGML_BMI2",
    "GGML_F16C",
    "GGML_FMA",
    "GGML_LLAMAFILE",
    "GGML_NATIVE",
    "GGML_OPENMP",
    "GGML_SSE42",
    "VULKAN_SDK",
];

fn has(feature: &str) -> bool {
    env::var_os(format!("CARGO_FEATURE_{feature}")).is_some()
}

fn main() {
    for missing in [
        "COREML",
        "CUDA",
        "HIPBLAS",
        "INTEL_SYCL",
        "OPENBLAS",
        "OPENMP",
    ] {
        assert!(
            !has(missing),
            "{missing} is not in this copy of whisper.cpp, see its README.md"
        );
    }
    let (metal, vulkan) = (has("METAL"), has("VULKAN"));
    let system = env::var("CARGO_CFG_TARGET_OS").unwrap();
    let out = PathBuf::from(env::var_os("OUT_DIR").unwrap());

    for file in ["CMakeLists.txt", "build.rs", "wrapper.h", "whisper.cpp"] {
        println!("cargo:rerun-if-changed={file}");
    }
    for name in SETTINGS {
        println!("cargo:rerun-if-env-changed={name}");
    }
    if let Some(file) = env::var_os("CMAKE_PROJECT_INCLUDE") {
        println!("cargo:rerun-if-changed={}", Path::new(&file).display());
    }

    // whisper-rs asks for it.
    let (_, version) = env!("CARGO_PKG_VERSION").split_once("cpp.").unwrap();
    println!("cargo:WHISPER_CPP_VERSION={version}");

    bindings(vulkan, &out.join("bindings.rs"));
    engine(metal, vulkan, &system);

    search(&out.join("build")).expect("the libraries of whisper.cpp");
    for library in ["whisper", "parakeet", "ggml", "ggml-base", "ggml-cpu"] {
        println!("cargo:rustc-link-lib=static={library}");
    }
    if vulkan {
        println!("cargo:rustc-link-lib=static=ggml-vulkan");
        let sdk = env::var_os("VULKAN_SDK").map(PathBuf::from);
        if system == "windows" {
            let sdk = sdk.expect("install the Vulkan SDK and set VULKAN_SDK");
            println!("cargo:rustc-link-search={}", sdk.join("Lib").display());
            println!("cargo:rustc-link-lib=vulkan-1");
        } else {
            println!("cargo:rustc-link-lib=vulkan");
        }
    }
    match system.as_str() {
        "macos" => {
            println!("cargo:rustc-link-lib=static=ggml-blas");
            println!("cargo:rustc-link-lib=framework=Accelerate");
            println!("cargo:rustc-link-lib=framework=Foundation");
            if metal {
                println!("cargo:rustc-link-lib=static=ggml-metal");
                println!("cargo:rustc-link-lib=framework=Metal");
                println!("cargo:rustc-link-lib=framework=MetalKit");
            }
            println!("cargo:rustc-link-lib=dylib=c++");
        }
        "windows" => println!("cargo:rustc-link-lib=advapi32"),
        _ => println!("cargo:rustc-link-lib=dylib=stdc++"),
    }
}

/// Declares the functions of the headers in Rust.
fn bindings(vulkan: bool, to: &Path) {
    let mut headers = bindgen::Builder::default()
        .header("wrapper.h")
        .clang_args(["-I./whisper.cpp/include", "-I./whisper.cpp/ggml/include"]);
    if vulkan {
        headers = headers.clang_arg("-DGGML_USE_VULKAN=1");
    }
    headers
        .generate()
        .expect("the headers of whisper.cpp: is LLVM (libclang) installed?")
        .write_to_file(to)
        .expect("write the bindings");
}

fn engine(metal: bool, vulkan: bool, system: &str) {
    let on = |is: bool| if is { "ON" } else { "OFF" };
    let mut config = cmake::Config::new(".");
    config
        // Also in a debug build of the app: without optimization it takes
        // minutes for a sentence.
        .profile("Release")
        .define("BUILD_SHARED_LIBS", "OFF")
        .define("GGML_METAL", on(metal))
        .define("GGML_OPENMP", "OFF")
        .define("GGML_VULKAN", on(vulkan))
        .define("WHISPER_ALL_WARNINGS", "OFF")
        .define("WHISPER_ALL_WARNINGS_3RD_PARTY", "OFF")
        .define("WHISPER_BUILD_EXAMPLES", "OFF")
        .define("WHISPER_BUILD_TESTS", "OFF")
        .pic(true);
    if metal {
        config.define("GGML_METAL_EMBED_LIBRARY", "ON");
        config.define("GGML_METAL_NDEBUG", "ON");
    }
    if system == "windows" {
        config.cxxflag("/utf-8");
    }
    for (name, value) in env::vars() {
        if ["CMAKE_", "GGML_", "WHISPER_"]
            .iter()
            .any(|it| name.starts_with(it))
        {
            config.define(&name, &value);
        }
    }
    config.build();
}

/// Tells the linker where the libraries are: each kind of generator puts them
/// somewhere else.
fn search(folder: &Path) -> io::Result<()> {
    println!("cargo:rustc-link-search=native={}", folder.display());
    for entry in std::fs::read_dir(folder)? {
        let path = entry?.path();
        if path.is_dir() {
            search(&path)?;
        }
    }
    Ok(())
}
