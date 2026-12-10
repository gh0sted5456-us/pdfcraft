package us.gh0sted5456.runic;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.MimeTypeMap;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.ValueCallback;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.view.View;
import android.view.WindowInsets;
import android.os.Build;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;
import org.json.JSONObject;

public final class MainActivity extends Activity {
    private static final String ORIGIN = "https://appassets.androidplatform.net/";
    private static final int OPEN = 1, SAVE = 2, WEB_FILE = 3;
    private static final long MAX = 64L << 20;
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private WebView web;
    private volatile boolean ready, dirty;
    private Uri incoming;
    private File pending, partial;
    private OutputStream saving;
    private long savedBytes;
    private String saveName = "document.pdf";
    private boolean choosingSave;
    private ValueCallback<Uri[]> fileChooser;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        pending = new File(getFilesDir(), "pending-save.pdf");
        partial = new File(getFilesDir(), "pending-save.part");
        saveName = getPreferences(0).getString("saveName", "document.pdf");
        web = new WebView(this);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileChooser != null) fileChooser.onReceiveValue(null);
                fileChooser = callback;
                startActivityForResult(params.createIntent(), WEB_FILE);
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(), "Native");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                // PDF links never load untrusted HTML into the page with the native bridge.
                if (request.isForMainFrame() && "https".equals(request.getUrl().getScheme()) && !trusted(request.getUrl())) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, request.getUrl())); }
                    catch (android.content.ActivityNotFoundException error) { status("Install a browser to open external web links."); }
                }
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (!trusted(uri) || !"GET".equals(request.getMethod())) return denied();
                String path = uri.getPath();
                try {
                    if (path == null || path.contains("..") || path.contains("\\")) return denied();
                    if (path.startsWith("/documents/")) {
                        String id = path.substring(11);
                        if (!id.matches("[a-f0-9-]+\\.pdf")) return denied();
                        return response("application/pdf", new FileInputStream(new File(getCacheDir(), id)));
                    }
                    String file = path.substring(1);
                    String mime = file.endsWith(".js") ? "text/javascript" : file.endsWith(".wasm") ? "application/wasm" : MimeTypeMap.getSingleton().getMimeTypeFromExtension(MimeTypeMap.getFileExtensionFromUrl(file));
                    return response(mime == null ? "application/octet-stream" : mime, getAssets().open(file));
                } catch (IOException error) { return denied(); }
            }
        });
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xfff7f6fb);
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                android.graphics.Insets keyboard = insets.getInsets(WindowInsets.Type.ime());
                root.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, keyboard.bottom));
            } else root.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(), insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets;
        });
        setContentView(root);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        root.requestApplyInsets();
        accept(getIntent());
        web.loadUrl(ORIGIN + "viewer.html?mobile=1");
    }
    private static boolean trusted(Uri uri) { return "https".equals(uri.getScheme()) && "appassets.androidplatform.net".equals(uri.getHost()) && uri.getPort() == -1; }
    private static WebResourceResponse response(String mime, InputStream stream) { return new WebResourceResponse(mime, null, stream); }
    private static WebResourceResponse denied() { return new WebResourceResponse("text/plain", "UTF-8", 403, "Forbidden", Collections.emptyMap(), new ByteArrayInputStream(new byte[0])); }
    private void js(String call) { runOnUiThread(() -> web.evaluateJavascript(call, null)); }
    private void status(String text) { js("window.runicStatus(" + JSONObject.quote(text) + ")"); }
    @Override protected void onNewIntent(Intent intent) { super.onNewIntent(intent); accept(intent); }
    private void accept(Intent intent) {
        Uri uri;
        try { uri = Intent.ACTION_SEND.equals(intent.getAction()) ? intent.getParcelableExtra(Intent.EXTRA_STREAM) : intent.getData(); }
        catch (RuntimeException error) { status("The shared PDF could not be read."); return; }
        if (uri == null) return;
        incoming = uri;
        if (ready) { incoming = null; prepare(uri); }
    }
    private void prepare(Uri uri) {
        status("Preparing PDF…");
        io.execute(() -> {
            File file = new File(getCacheDir(), UUID.randomUUID() + ".pdf");
            try {
                String name = "document.pdf";
                if ("content".equals(uri.getScheme())) {
                    try (android.database.Cursor cursor = getContentResolver().query(uri, new String[]{android.provider.OpenableColumns.DISPLAY_NAME}, null, null, null)) {
                        if (cursor != null && cursor.moveToFirst()) name = cursor.getString(0);
                    }
                    try (InputStream input = getContentResolver().openInputStream(uri)) { copyPdf(input, file); }
                } else {
                    URL url = new URL(uri.toString());
                    for (int redirects = 0; ; redirects++) {
                        if (!"https".equals(url.getProtocol()) || url.getUserInfo() != null || redirects > 5) throw new IOException("Use an HTTPS PDF link without a username or password.");
                        HttpURLConnection connection = (HttpURLConnection) url.openConnection();
                        connection.setInstanceFollowRedirects(false);
                        connection.setConnectTimeout(15000); connection.setReadTimeout(30000);
                        try {
                            int code = connection.getResponseCode();
                            if (code >= 300 && code < 400) { url = new URL(url, connection.getHeaderField("Location")); continue; }
                            if (code != 200) throw new IOException("The site returned HTTP " + code + ". Download the PDF in your browser, then share it to Runic.");
                            if (connection.getContentLengthLong() > MAX) throw new IOException("The Android preview supports PDFs up to 64 MiB.");
                            try (InputStream input = connection.getInputStream()) { copyPdf(input, file); }
                            name = new File(url.getPath()).getName();
                            break;
                        } finally { connection.disconnect(); }
                    }
                }
                try (InputStream input = new FileInputStream(file)) {
                    byte[] head = new byte[1024]; int count = input.read(head);
                    if (count < 5 || !new String(head, 0, count, StandardCharsets.ISO_8859_1).contains("%PDF-")) throw new IOException("This is not a PDF. The link may require signing in through your browser.");
                }
                js("window.runicOpen(" + JSONObject.quote(file.getName()) + "," + JSONObject.quote(cleanName(name)) + ")");
            } catch (Exception error) { file.delete(); status("Could not open PDF: " + error.getMessage()); }
        });
    }
    private static void copyPdf(InputStream input, File file) throws IOException {
        if (input == null) throw new IOException("The selected file is unavailable.");
        try (OutputStream output = new FileOutputStream(file)) {
            byte[] buffer = new byte[32768]; long size = 0; int count;
            while ((count = input.read(buffer)) != -1) { size += count; if (size > MAX) throw new IOException("The Android preview supports PDFs up to 64 MiB."); output.write(buffer, 0, count); }
        }
    }
    private static String cleanName(String name) {
        String value = name == null ? "document.pdf" : name.replaceAll("[\\\\/\\p{Cntrl}<>:\"|?*]", "_");
        if (value.isEmpty() || value.equals(".") || value.equals("..")) value = "document.pdf";
        return value.substring(0, Math.min(180, value.length()));
    }
    private void chooseSave() {
        if (choosingSave) return;
        choosingSave = true;
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/pdf").putExtra(Intent.EXTRA_TITLE, saveName);
        startActivityForResult(intent, SAVE);
    }
    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == WEB_FILE && fileChooser != null) {
            Uri[] uris = WebChromeClient.FileChooserParams.parseResult(result, data);
            ValueCallback<Uri[]> callback = fileChooser; fileChooser = null;
            io.execute(() -> {
                boolean valid = uris != null;
                if (uris != null) for (Uri uri : uris) {
                    try (InputStream input = getContentResolver().openInputStream(uri)) {
                        if (!"content".equals(uri.getScheme()) || input == null) throw new IOException("Choose a document from the Android file picker.");
                        byte[] buffer = new byte[32768]; long count = 0; int read;
                        while ((read = input.read(buffer)) != -1) { count += read; if (count > MAX) throw new IOException("The Android preview supports files up to 64 MiB."); }
                    } catch (IOException | RuntimeException error) { valid = false; status(error.getMessage()); break; }
                }
                final Uri[] selected = valid ? uris : null;
                runOnUiThread(() -> callback.onReceiveValue(selected));
            });
            return;
        }
        if (request == OPEN && result == RESULT_OK && data != null && data.getData() != null) prepare(data.getData());
        if (request != SAVE) return;
        choosingSave = false;
        if (result != RESULT_OK || data == null || data.getData() == null) { js("window.runicSaveFailed('Save cancelled.')"); return; }
        Uri destination = data.getData();
        io.execute(() -> {
            try (InputStream input = new FileInputStream(pending); OutputStream output = getContentResolver().openOutputStream(destination, "w")) {
                if (output == null) throw new IOException("The destination is unavailable.");
                byte[] buffer = new byte[32768]; int count;
                while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
                output.flush();
            } catch (IOException | RuntimeException error) { js("window.runicSaveFailed(" + JSONObject.quote(error.getMessage()) + ")"); return; }
            pending.delete();
            js("window.runicSaved()");
        });
    }
    @Override public void onBackPressed() {
        web.evaluateJavascript("!!document.querySelector('#actions')?.open", value -> {
            if ("true".equals(value)) web.evaluateJavascript("document.querySelector('#actions').close()", null);
            else leave();
        });
    }
    private void leave() {
        if (dirty || pending.exists()) new AlertDialog.Builder(this).setMessage("Edits or a pending save are still open. Leave Runic?").setNegativeButton("Keep editing", null).setPositiveButton("Leave", (dialog, which) -> finish()).show();
        else super.onBackPressed();
    }
    @Override protected void onDestroy() { super.onDestroy(); web.destroy(); io.shutdown(); }

    private final class Bridge {
        @JavascriptInterface public void ready() {
            ready = true;
            if (pending.exists()) { dirty = true; js("window.runicRecovered()"); }
            Uri uri = incoming; incoming = null; if (uri != null) prepare(uri);
        }
        @JavascriptInterface public void dirty(boolean value) { dirty = value; }
        @JavascriptInterface public void opened(String id) { if (id.matches("[a-f0-9-]+\\.pdf")) new File(getCacheDir(), id).delete(); }
        @JavascriptInterface public void open() { runOnUiThread(() -> startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/pdf"), OPEN)); }
        @JavascriptInterface public void web() {
            runOnUiThread(() -> {
                EditText address = new EditText(MainActivity.this); address.setHint("https://example.com/document.pdf"); address.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_VARIATION_URI);
                new AlertDialog.Builder(MainActivity.this).setTitle("Open web PDF").setView(address).setNegativeButton("Cancel", null).setPositiveButton("Open", (dialog, which) -> prepare(Uri.parse(address.getText().toString().trim()))).show();
            });
        }
        @JavascriptInterface public synchronized boolean beginSave(String name) {
            if (pending.exists() || saving != null) { status("Finish the pending save before saving again."); return false; }
            try { saveName = cleanName(name); savedBytes = 0; saving = new FileOutputStream(partial); return true; }
            catch (IOException error) { status("Could not prepare save: " + error.getMessage()); return false; }
        }
        @JavascriptInterface public synchronized boolean saveChunk(String base64) {
            if (saving == null || base64.length() > 65536) return false;
            try { byte[] bytes = Base64.decode(base64, Base64.DEFAULT); savedBytes += bytes.length; if (savedBytes > MAX) throw new IOException("Save exceeds the Android preview limit."); saving.write(bytes); return true; }
            catch (IOException | IllegalArgumentException error) { abortSave(); return false; }
        }
        @JavascriptInterface public synchronized void abortSave() {
            try { if (saving != null) saving.close(); } catch (IOException error) { status("Could not close the partial save."); }
            saving = null; partial.delete();
        }
        @JavascriptInterface public synchronized void endSave() {
            try {
                if (saving == null) throw new IOException("The saved copy was not prepared.");
                saving.close(); saving = null;
                if (!partial.renameTo(pending)) throw new IOException("Could not retain the saved copy.");
                getPreferences(0).edit().putString("saveName", saveName).apply();
                runOnUiThread(() -> chooseSave());
            } catch (IOException error) { abortSave(); js("window.runicSaveFailed(" + JSONObject.quote(error.getMessage()) + ")"); }
        }
        @JavascriptInterface public boolean retrySave() { if (!pending.exists()) return false; runOnUiThread(() -> chooseSave()); return true; }
    }
}
