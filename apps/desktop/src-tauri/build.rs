fn main() {
    println!("cargo:rerun-if-env-changed=MEDIADISPATCH_SERVER");
    tauri_build::build()
}
