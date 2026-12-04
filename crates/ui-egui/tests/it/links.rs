//! Lion PDF keeps its own interface without upstream community promotion.

use egui_kittest::{Harness, kittest::Queryable};
use pdfcraft_ui_egui::{Dialog, PdfCraftApp};

fn harness(setup: impl FnOnce(&mut PdfCraftApp) + 'static) -> Harness<'static, PdfCraftApp> {
    let mut h = Harness::builder().with_size(egui::vec2(1400.0, 900.0)).build_eframe(move |_| {
        let mut app = PdfCraftApp::new();
        app.set_option("language", "en").unwrap();
        setup(&mut app);
        app
    });
    h.run_steps(4);
    h
}

fn no_promotion(h: &Harness<'static, PdfCraftApp>) {
    for label in [
        "ArtCraft Community",
        "Upstream PdfCraft community",
        "Join our Discord",
        "PdfCraft web page",
        "PdfCraft on GitHub",
        "ArtCraft website",
        "Hide community card",
        "Based on PdfCraft by the ArtCraft team and community.",
        "Contributors",
        "Models",
    ] {
        assert!(h.query_by_label(label).is_none(), "unexpected upstream promotion: {label}");
    }
}

#[test]
fn home_keeps_tools_without_upstream_promotion_even_with_old_settings() {
    let h = harness(|app| app.restore(r#"{"show_community":true}"#));
    h.get_by_label("Welcome to Lion PDF");
    h.get_by_label("Recommended tools");
    h.get_by_label("Lion PDF works offline. No telemetry, no account, and no cloud processing unless you add a provider.");
    h.get_by_label("Open file");
    no_promotion(&h);
    assert!(!h.state().persist().contains("show_community"));
}

#[test]
fn removed_help_commands_cannot_open_upstream_pages() {
    let mut h = harness(|_| {});
    h.get_by_label("Help").click();
    h.run_steps(2);
    no_promotion(&h);
    for command in ["help.discord", "help.app_page", "help.github", "help.website"] {
        assert!(pdfcraft_engine::commands::command(command).is_none());
        assert!(!h.state_mut().execute(command));
        assert!(h.state().last_opened_url.is_none());
    }
}

#[test]
fn about_shows_lion_identity_without_upstream_promotion() {
    let h = harness(|app| app.dialog = Some(Dialog::About));
    h.get_by_label("Lion PDF application icon");
    h.get_by_label("Personal build by @gh0sted5456-us");
    no_promotion(&h);
}

#[test]
fn about_brand_and_owner_remain_centered_at_normal_and_narrow_widths() {
    for width in [1400.0, 640.0] {
        let mut h = Harness::builder().with_size(egui::vec2(width, 850.0)).build_eframe(|_| {
            let mut app = PdfCraftApp::new();
            app.set_option("language", "en").unwrap();
            app.dialog = Some(Dialog::About);
            app
        });
        h.run_steps(8);
        for label in ["Lion PDF", "Personal build by @gh0sted5456-us"] {
            assert!((h.get_by_label(label).rect().center().x - width / 2.0).abs() < 1.5, "{label} is off center at {width}");
        }
        no_promotion(&h);
    }
}
