fn main() {
    println!("cargo:rerun-if-changed=app.m");
    cc::Build::new()
        .define(
            "ASSET_DIR",
            Some(format!("\"{}/assets\"", env!("CARGO_MANIFEST_DIR")).as_str()),
        )
        .file("app.m")
        .flag("-fobjc-arc")
        .compile("app");
    for name in ["Cocoa", "CoreText", "CoreGraphics"] {
        println!("cargo:rustc-link-lib=framework={name}");
    }
}
