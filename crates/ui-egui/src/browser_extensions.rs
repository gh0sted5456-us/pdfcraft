//! Optional browser setup lives in Settings; the browsers retain control over installation.

use crate::PdfCraftApp;
use std::path::PathBuf;

#[cfg(any(target_os = "windows", test))]
fn guide_in(directory: &std::path::Path) -> Option<PathBuf> {
    let guide = directory.join("browser-extensions").join("setup.html");
    guide.is_file().then_some(guide)
}

fn installed_guide() -> Option<PathBuf> {
    #[cfg(target_os = "windows")]
    {
        let executable = std::env::current_exe().ok()?;
        guide_in(executable.parent()?)
    }
    #[cfg(not(target_os = "windows"))]
    None
}

pub(crate) fn preferences(ui: &mut egui::Ui, app: &mut PdfCraftApp) {
    ui.label(tl!("Chrome and Firefox extensions are optional. Runic never enables them or changes your browser's PDF defaults automatically."));
    ui.add_space(12.0);
    ui.label(tl!("Chrome preview uses Developer mode and Load unpacked."));
    ui.label(tl!("Firefox preview uses Load Temporary Add-on and must be loaded again after Firefox closes."));
    ui.add_space(12.0);
    let guide = installed_guide();
    if ui.add_enabled(guide.is_some(), egui::Button::new(tl!("Set up browser extensions…"))).clicked() {
        #[cfg(target_os = "windows")]
        if let Some(guide) = guide.as_ref() {
            let result = std::env::var_os("SystemRoot")
                .map(PathBuf::from)
                .filter(|root| root.is_absolute())
                .ok_or_else(|| tl!("Windows system folder is unavailable.").to_owned())
                .and_then(|root| std::process::Command::new(root.join("explorer.exe")).arg(guide).spawn().map_err(|error| error.to_string()));
            if let Err(error) = result {
                app.notify_fmt("Could not open browser setup: {error}", &[("error", error.as_str())]);
            }
        }
    }
    #[cfg(not(target_os = "windows"))]
    let _ = app;
    if guide.is_none() {
        ui.label(tl!("Browser setup files are available with the Windows installer that includes the browser extensions."));
    }
    ui.add_space(12.0);
    ui.label(tl!("The setup guide lets you choose either browser. To disable or remove Runic later, use that browser's extensions settings."));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn setup_guide_must_be_a_file_beside_this_copy_of_runic() {
        let folder = std::env::temp_dir().join(format!("runic-browser-guide-{}", std::process::id()));
        std::fs::create_dir(&folder).unwrap();
        assert!(guide_in(&folder).is_none());
        let guide = folder.join("browser-extensions/setup.html");
        std::fs::create_dir_all(&guide).unwrap();
        assert!(guide_in(&folder).is_none());
        std::fs::remove_dir(&guide).unwrap();
        std::fs::write(&guide, "owned setup guide").unwrap();
        assert_eq!(guide_in(&folder).as_deref(), Some(guide.as_path()));
        assert!(guide_in(&folder.join("another-copy")).is_none());
        std::fs::remove_file(&guide).unwrap();
        std::fs::remove_dir(folder.join("browser-extensions")).unwrap();
        std::fs::remove_dir(&folder).unwrap();
    }
}
