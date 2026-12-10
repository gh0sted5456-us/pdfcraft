//! The original Runic application mark, with transparent surroundings for every interface theme.

pub fn png(dark: bool) -> &'static [u8] {
    if dark {
        include_bytes!("../../../assets/app-icon/pdfcraft-dark.png")
    } else {
        include_bytes!("../../../assets/app-icon/hicolor/256x256/apps/ai.storyteller.pdfcraft.png")
    }
}

pub fn window_icon(dark: bool) -> Result<egui::IconData, image::ImageError> {
    let image = image::load_from_memory(png(dark))?.into_rgba8();
    Ok(egui::IconData { width: image.width(), height: image.height(), rgba: image.into_raw() })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn theme_icons_decode_with_clear_edges_and_the_same_original_artwork() {
        let light = window_icon(false).unwrap();
        let dark = window_icon(true).unwrap();
        assert_eq!((light.width, light.height), (dark.width, dark.height));
        assert_eq!(light.width, light.height);
        assert!(light.width >= 256);
        assert_eq!(light.rgba[3], 0, "transparent outer corner");
        assert!(light.rgba.as_chunks::<4>().0.iter().any(|p| p[3] == 255), "nonempty artwork");
        assert_eq!(light.rgba, dark.rgba, "Runic's coloured mark stays consistent across themes");
    }
}
