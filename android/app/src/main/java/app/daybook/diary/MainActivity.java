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
import android.util.Base64;
import android.view.View;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.activity.ComponentActivity;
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
public class MainActivity extends ComponentActivity {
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
        setContentView(web);
        // keep the page clear of the status bar and the gesture bar
        ViewCompat.setOnApplyWindowInsetsListener(web, (v, insets) -> {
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
        s.setUserAgentString(s.getUserAgentString() + " YliopAndroid/1");
        if (WebViewFeature.isFeatureSupported(WebViewFeature.SAFE_BROWSING_ENABLE)) androidx.webkit.WebSettingsCompat.setSafeBrowsingEnabled(s, true);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (u.toString().startsWith(HOME)) return false;          // Yliop itself
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
                return true;                                              // everything else: the browser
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
                    handle(message, reply);
                });
        }

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() { if (web.canGoBack()) web.goBack(); else finish(); }
        });

        if (saved != null) web.restoreState(saved);
        else web.loadUrl(HOME + hashFrom(getIntent()));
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
                case "notify": {
                    showNotification(m.optString("title", "Yliop"), m.optString("body", ""), m.optString("hash", "today"));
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

    private String permState() {
        if (!NotificationManagerCompat.from(this).areNotificationsEnabled()) return Build.VERSION.SDK_INT >= 33 ? "default" : "denied";
        return "granted";
    }

    private void answer(JavaScriptReplyProxy reply, String id, String key, Object value) {
        if (reply == null) return;
        try { reply.postMessage(new JSONObject().put("id", id).put(key, value).toString()); } catch (Exception ignored) { }
    }

    private void showNotification(String title, String body, String hash) {
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null)
            nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Lembretes", NotificationManager.IMPORTANCE_DEFAULT));
        Intent open = new Intent(this, MainActivity.class).putExtra("hash", hash.matches("[a-z]{2,20}") ? hash : "today")
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(this, (title + body).hashCode(), open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        NotificationCompat.Builder n = new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(android.R.drawable.ic_popup_reminder)
            .setContentTitle(title.length() > 120 ? title.substring(0, 120) : title)
            .setContentText(body.length() > 300 ? body.substring(0, 300) : body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setAutoCancel(true).setContentIntent(pi);
        try { NotificationManagerCompat.from(this).notify((title + body).hashCode(), n.build()); } catch (SecurityException ignored) { }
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
            if (result == Activity.RESULT_OK && data != null && data.getData() != null && pendingSave != null) {
                try (OutputStream o = getContentResolver().openOutputStream(data.getData())) { o.write(pendingSave); ok = true; } catch (Exception ignored) { }
            }
            pendingSave = null;
            answer(replyTo, pendingId, "ok", ok); replyTo = null;
        }
    }

    @Override protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }
    @Override protected void onPause() { super.onPause(); android.webkit.CookieManager.getInstance().flush(); }
}
