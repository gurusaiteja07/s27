package com.s27tracker;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.content.res.AssetManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Build;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.view.WindowManager;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;

/**
 * Spring 2027 Tracker — WebView shell over the PWA in assets/.
 * Framework-only APIs (no androidx): minSdk 26 has Notification channels,
 * NotificationManager.areNotificationsEnabled and runtime permissions.
 *
 * Adds the AndroidNotify JavaScript bridge so reminder notifications
 * work as real system notifications inside the WebView.
 */
public class MainActivity extends Activity {

    private static final String START_URL = "file:///android_asset/index.html";
    private static final String CHANNEL_ID = "tracker";
    private static final int NOTIF_REQ = 42;
    private static final String PREFS = "s27tracker";
    private static final String KEY_SEED = "assets_v2";   // bump to force re-extract

    private WebView webView;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        ensureAssets();
        ensureChannel();

        webView = new WebView(this);
        setContentView(webView);

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);              // localStorage: the app's whole database
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String url = String.valueOf(request.getUrl());
                if (url.startsWith(START_URL) || url.startsWith("file:///android_asset/")) {
                    return false; // stay in-app
                }
                return true;      // external links open in the browser
            }
        });

        webView.addJavascriptInterface(new AndroidNotify(), "AndroidNotify");
        webView.loadUrl(START_URL);

        maybeAskNotificationPermission();
    }

    /* ---------------- notification bridge ---------------- */

    private void ensureChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(
                    CHANNEL_ID, "Reminders", NotificationManager.IMPORTANCE_DEFAULT);
            ch.setDescription("Attendance, exam and project reminders");
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null) nm.createNotificationChannel(ch);
        }
    }

    private NotificationManager notifManager() {
        return (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
    }

    private void maybeAskNotificationPermission() {
        if (Build.VERSION.SDK_INT >= 33) {
            if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, NOTIF_REQ);
            }
        }
    }

    public class AndroidNotify {

        @JavascriptInterface
        public boolean supported() {
            return true;
        }

        @JavascriptInterface
        public boolean hasPermission() {
            NotificationManager nm = notifManager();
            return nm != null && nm.areNotificationsEnabled();
        }

        @JavascriptInterface
        public boolean notify(String title, String body) {
            try {
                NotificationManager nm = notifManager();
                if (nm == null) return false;
                if (!nm.areNotificationsEnabled()) {
                    maybeAskNotificationPermission();
                    return false;
                }
                Bitmap large = loadAppIcon();
                Notification.Builder b = new Notification.Builder(MainActivity.this, CHANNEL_ID)
                        .setSmallIcon(getApplicationInfo().icon)
                        .setContentTitle(title == null ? "S27 Tracker" : title)
                        .setContentText(body == null ? "" : body)
                        .setStyle(new Notification.BigTextStyle().bigText(body == null ? "" : body))
                        .setPriority(Notification.PRIORITY_DEFAULT)
                        .setAutoCancel(true);
                if (large != null) b.setLargeIcon(large);

                nm.notify((int) (System.currentTimeMillis() % Integer.MAX_VALUE), b.build());
                return true;
            } catch (Throwable t) {
                return false;
            }
        }

        private Bitmap loadAppIcon() {
            try {
                AssetManager am = getAssets();
                try (InputStream in = am.open("icons/icon-512.png")) {
                    Bitmap bmp = BitmapFactory.decodeStream(in);
                    if (bmp == null) return null;
                    int min = Math.min(bmp.getWidth(), bmp.getHeight());
                    Bitmap out = Bitmap.createBitmap(min, min, Bitmap.Config.ARGB_8888);
                    android.graphics.Canvas c = new android.graphics.Canvas(out);
                    c.drawBitmap(bmp, (min - bmp.getWidth()) / 2f, (min - bmp.getHeight()) / 2f, null);
                    return out;
                }
            } catch (Throwable t) {
                return null;
            }
        }
    }

    /* ---------------- asset extraction ---------------- */

    private void ensureAssets() {
        SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        String ver = prefs.getString(KEY_SEED, "");
        File marker = new File(getFilesDir(), "seed.marker");
        File index = new File(getFilesDir(), "www/index.html");
        if (index.exists() && marker.exists() && "v2".equals(ver)) return;

        File www = new File(getFilesDir(), "www");
        deleteRecursive(www);
        try {
            copyAssetDir("icons", new File(www, "icons"));
            String[] files = {"index.html", "manifest.webmanifest", "sw.js"};
            for (String f : files) copyAssetFile(f, new File(www, f));
            String[] js = {"quotes.js", "store.js", "charts.js", "weeksheet.js", "app.js"};
            for (String f : js) copyAssetFile("js/" + f, new File(www, "js/" + f));
            String[] css = {"styles.css"};
            for (String f : css) copyAssetFile("css/" + f, new File(www, "css/" + f));
            try (FileOutputStream out = new FileOutputStream(marker)) {
                out.write("v2".getBytes());
            }
            prefs.edit().putString(KEY_SEED, "v2").apply();
        } catch (Exception e) {
            // ignore — loadUrl still serves from android_asset/
        }
    }

    private void copyAssetFile(String assetPath, File dest) throws Exception {
        dest.getParentFile().mkdirs();
        try (InputStream in = getAssets().open(assetPath);
             FileOutputStream out = new FileOutputStream(dest)) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        }
    }

    private void copyAssetDir(String assetDir, File destDir) throws Exception {
        String[] list = getAssets().list(assetDir);
        if (list == null) return;
        if (list.length == 0) { copyAssetFile(assetDir, destDir); return; }
        destDir.mkdirs();
        for (String child : list) {
            copyAssetDir(assetDir + "/" + child, new File(destDir, child));
        }
    }

    private void deleteRecursive(File f) {
        if (f == null || !f.exists()) return;
        File[] kids = f.listFiles();
        if (kids != null) for (File k : kids) deleteRecursive(k);
        f.delete();
    }

    /* ---------------- hardware back → More page, then exit ---------------- */

    @Override
    public void onBackPressed() {
        if (webView == null) { super.onBackPressed(); return; }
        // The page decides: from any section → More (returns "true"), on More → exit ("false").
        webView.evaluateJavascript(
                "(window.__navBack ? window.__navBack() : false) + ''",
                value -> {
                    if (!"true".equals(value)) {
                        runOnUiThread(() -> realBack());
                    }
                });
    }

    private void realBack() {
        super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.loadUrl("about:blank");
            webView.destroy();
        }
        super.onDestroy();
    }
}
