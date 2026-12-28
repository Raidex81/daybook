package app.daybook.diary;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.DocumentsContract;
import android.util.Base64;
import android.view.View;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.fragment.app.FragmentActivity;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import android.security.keystore.KeyPermanentlyInvalidatedException;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import java.nio.charset.StandardCharsets;
import androidx.activity.OnBackPressedCallback;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import org.json.JSONObject;

import java.io.OutputStream;
import java.util.Collections;

/**
 * Yliop for Android: a full-screen view of Yliop (https://raidex81.github.io/daybook/app/),
 * the same app and data as on the PC. Its pages update by themselves, so this shell rarely changes.
 *
 * Security: only the Yliop address is ever shown inside the app (anything else opens in the
 * browser); the native helpers below answer only messages from that origin; no file access,
 * no mixed content, Safe Browsing on, no remote debugging, and the app's data is excluded from
 * Android backups (see the manifest).
 */
public class MainActivity extends FragmentActivity {
    static final String ORIGIN = "https://raidex81.github.io";
    static final String HOME = ORIGIN + "/daybook/app/";
    static final String CHANNEL = "reminders";
    static final int PICK = 41, SAVE = 42, PERM = 43;

    private WebView web;
    private ValueCallback<Uri[]> pickCallback;
    private byte[] pendingSave;
    private JavaScriptReplyProxy replyTo;
    private String pendingId;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        WebView.setWebContentsDebuggingEnabled(false);
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#0b1230"));
        // The page sits inside a frame that keeps it between the status bar, the navigation bar
        // and the keyboard (a WebView ignores its own padding, so the frame does it).
        android.widget.FrameLayout frame = new android.widget.FrameLayout(this);
        frame.setBackgroundColor(Color.parseColor("#0b1230"));
        frame.addView(web, new android.widget.FrameLayout.LayoutParams(-1, -1));
        setContentView(frame);
        ViewCompat.setOnApplyWindowInsetsListener(frame, (v, insets) -> {
            Insets b = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime());
            v.setPadding(b.left, b.top, b.right, b.bottom);
            return WindowInsetsCompat.CONSUMED;
        });

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setSupportMultipleWindows(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setUserAgentString(s.getUserAgentString() + " YliopAndroid/2");
        if (WebViewFeature.isFeatureSupported(WebViewFeature.SAFE_BROWSING_ENABLE)) androidx.webkit.WebSettingsCompat.setSafeBrowsingEnabled(s, true);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (isYliop(u)) return false;                             // Yliop itself
                if (req.isForMainFrame()) openOutside(u);                 // everything else: the browser
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (pickCallback != null) pickCallback.onReceiveValue(null);
                pickCallback = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                try { startActivityForResult(i, PICK); } catch (Exception e) { pickCallback = null; return false; }
                return true;
            }
        });

        // Native helpers for the page (downloads, notifications), only for the Yliop origin.
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(web, "YliopAndroid", Collections.singleton(ORIGIN),
                (view, message, sourceOrigin, isMainFrame, reply) -> {
                    if (!isMainFrame || !ORIGIN.equals(sourceOrigin.toString().replaceAll("/$", ""))) return;
                    // the origin is shared by every raidex81.github.io page: answer only while Yliop itself is shown
                    runOnUiThread(() -> { String at = web.getUrl(); if (at != null && isYliop(Uri.parse(at))) handle(message, reply); });
                });
        }

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() { if (web.canGoBack()) web.goBack(); else finish(); }
        });

        if (saved != null) web.restoreState(saved);
        else web.loadUrl(HOME + hashFrom(getIntent()));
    }

    // Yliop's own pages only: https, exactly this host and port, under /daybook/app/, no ".." tricks
    static boolean isYliop(Uri u) {
        if (u == null || !"https".equals(u.getScheme()) || !"raidex81.github.io".equals(u.getHost())
                || u.getPort() != -1 || u.getUserInfo() != null) return false;
        String raw = u.getEncodedPath();
        if (raw == null || raw.contains("..") || raw.toLowerCase(java.util.Locale.ROOT).contains("%2e") || raw.contains("\\")) return false;
        return raw.equals("/daybook/app") || raw.startsWith("/daybook/app/");
    }

    // links leave the app only for the web, e-mail and phone numbers, and only to an app that opens browsable links
    private void openOutside(Uri u) {
        String sc = u.getScheme();
        if (sc == null || !(sc.equals("https") || sc.equals("http") || sc.equals("mailto") || sc.equals("tel"))) return;
        Intent i = new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE);
        i.setComponent(null); i.setSelector(null);
        try { startActivity(i); } catch (Exception ignored) { }
    }

    private String hashFrom(Intent i) {
        String h = i != null ? i.getStringExtra("hash") : null;
        return h != null && h.matches("[a-z]{2,20}") ? "#" + h : "";
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        String h = hashFrom(intent);
        if (!h.isEmpty()) web.evaluateJavascript("location.hash=" + JSONObject.quote(h), null);
    }

    private void handle(WebMessageCompat message, JavaScriptReplyProxy reply) {
        try {
            JSONObject m = new JSONObject(message.getData());
            String t = m.optString("t"), id = m.optString("id");
            switch (t) {
                case "save": {   // a file the page wants to keep: the person chooses where
                    pendingSave = Base64.decode(m.getString("b64"), Base64.DEFAULT);
                    replyTo = reply; pendingId = id;
                    Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType(m.optString("mime", "application/octet-stream"))
                        .putExtra(Intent.EXTRA_TITLE, m.optString("name", "yliop").replaceAll("[\\\\/:*?\"<>|]+", "-"));
                    startActivityForResult(i, SAVE);
                    break;
                }
                case "caps": {
                    JSONObject o = new JSONObject().put("id", id).put("schedule", true).put("bio", Bio.available(this))
                        .put("bioSet", Bio.prefs(this).contains("ct"));
                    reply.postMessage(o.toString());
                    break;
                }
                case "bioEnroll": {   // encrypt the PIN with the fingerprint-protected key
                    final String pin = m.optString("pin");
                    if (!pin.matches("\\d{4,12}")) { answer(reply, id, "ok", false); break; }
                    try {
                        Cipher ci = Cipher.getInstance("AES/GCM/NoPadding");
                        ci.init(Cipher.ENCRYPT_MODE, Bio.newKey());
                        prompt(ci, "Ativar a impressão digital", "Toca no sensor para ligar o desbloqueio do Yliop", new Done() {
                            public void ok(Cipher c) throws Exception {
                                byte[] ct = c.doFinal(pin.getBytes(StandardCharsets.UTF_8));
                                Bio.prefs(MainActivity.this).edit().putString("iv", Base64.encodeToString(c.getIV(), Base64.NO_WRAP))
                                    .putString("ct", Base64.encodeToString(ct, Base64.NO_WRAP)).apply();
                                answer(reply, id, "ok", true);
                            }
                            public void no() { Bio.off(MainActivity.this); answer(reply, id, "ok", false); }
                        });
                    } catch (Exception e) { Bio.off(this); answer(reply, id, "ok", false); }
                    break;
                }
                case "bioUnlock": {   // fingerprint → the PIN, which the page then checks like a typed PIN
                    android.content.SharedPreferences bp = Bio.prefs(this);
                    if (!bp.contains("ct")) { answer(reply, id, "none", true); break; }
                    try {
                        Cipher ci = Cipher.getInstance("AES/GCM/NoPadding");
                        ci.init(Cipher.DECRYPT_MODE, Bio.key(), new GCMParameterSpec(128, Base64.decode(bp.getString("iv", ""), Base64.NO_WRAP)));
                        final byte[] ct = Base64.decode(bp.getString("ct", ""), Base64.NO_WRAP);
                        prompt(ci, "Desbloquear o Yliop", "Usa a impressão digital", new Done() {
                            public void ok(Cipher c) throws Exception { answer(reply, id, "pin", new String(c.doFinal(ct), StandardCharsets.UTF_8)); }
                            public void no() { answer(reply, id, "cancel", true); }
                        });
                    } catch (KeyPermanentlyInvalidatedException e) { Bio.off(this); answer(reply, id, "invalid", true); }
                    catch (Exception e) { Bio.off(this); answer(reply, id, "invalid", true); }
                    break;
                }
                case "bioOff":
                    Bio.off(this);
                    answer(reply, id, "ok", true);
                    break;
                case "schedule": {   // the next days' reminders, scheduled with the alarm clock
                    org.json.JSONArray items = m.optJSONArray("items");
                    if (items != null) Scheduler.save(getApplicationContext(), items);
                    break;
                }
                case "notify": {
                    Notifier.show(this, m.optString("title", "Yliop"), m.optString("body", ""), m.optString("hash", "today"));
                    answer(reply, id, "ok", true);
                    break;
                }
                case "permState":
                    answer(reply, id, "state", permState());
                    break;
                case "permRequest":
                    if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                        replyTo = reply; pendingId = id;
                        requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, PERM);
                    } else answer(reply, id, "state", permState());
                    break;
                default: break;
            }
        } catch (Exception e) { /* ignore malformed messages */ }
    }

    interface Done { void ok(Cipher c) throws Exception; void no(); }

    private void prompt(Cipher cipher, String title, String subtitle, Done done) {
        BiometricPrompt bp = new BiometricPrompt(this, ContextCompat.getMainExecutor(this), new BiometricPrompt.AuthenticationCallback() {
            @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) {
                try { done.ok(r.getCryptoObject().getCipher()); } catch (Exception e) { done.no(); }
            }
            @Override public void onAuthenticationError(int code, CharSequence msg) { done.no(); }
        });
        BiometricPrompt.PromptInfo info = new BiometricPrompt.PromptInfo.Builder()
            .setTitle(title).setSubtitle(subtitle).setNegativeButtonText("Usar o PIN")
            .setAllowedAuthenticators(Bio.STRONG).setConfirmationRequired(false).build();
        bp.authenticate(info, new BiometricPrompt.CryptoObject(cipher));
    }

    private String permState() {
        if (!NotificationManagerCompat.from(this).areNotificationsEnabled()) return Build.VERSION.SDK_INT >= 33 ? "default" : "denied";
        return "granted";
    }

    private void answer(JavaScriptReplyProxy reply, String id, String key, Object value) {
        if (reply == null) return;
        try { reply.postMessage(new JSONObject().put("id", id).put(key, value).toString()); } catch (Exception ignored) { }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        super.onRequestPermissionsResult(code, perms, results);
        if (code == PERM) { answer(replyTo, pendingId, "state", permState()); replyTo = null; }
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code == PICK && pickCallback != null) {
            Uri u = result == Activity.RESULT_OK && data != null ? data.getData() : null;
            pickCallback.onReceiveValue(u != null ? new Uri[]{u} : null);
            pickCallback = null;
        } else if (code == SAVE) {
            boolean ok = false;
            Uri target = result == Activity.RESULT_OK && data != null ? data.getData() : null;
            // only a document the system's "Save as" picker just created (never this app's own files)
            if (target != null && pendingSave != null && "content".equals(target.getScheme())
                    && DocumentsContract.isDocumentUri(this, target) && !isOwnAuthority(target.getAuthority())) {
                try (OutputStream o = getContentResolver().openOutputStream(target, "wt")) { if (o != null) { o.write(pendingSave); ok = true; } } catch (Exception ignored) { }
            }
            pendingSave = null;
            answer(replyTo, pendingId, "ok", ok); replyTo = null;
        }
    }

    // any provider of this app (androidx adds some: <package>.androidx-startup, …) is never a place to save to
    private boolean isOwnAuthority(String authority) {
        if (authority == null) return true;
        String pkg = getPackageName();
        for (String a : authority.split(";")) if (a.equals(pkg) || a.startsWith(pkg + ".")) return true;
        return false;
    }

    @Override protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }
    @Override protected void onPause() { super.onPause(); android.webkit.CookieManager.getInstance().flush(); }
}
