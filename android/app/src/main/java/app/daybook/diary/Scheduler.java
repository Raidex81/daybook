package app.daybook.diary;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Reminders in advance, scheduled with the system alarm clock so they arrive with Yliop closed.
 * The page sends the next ~7 days of reminders whenever something changes; they are kept in the
 * app's private storage and scheduled again after a restart of the phone.
 */
final class Scheduler {
    private static final String PREFS = "yliop_reminders";
    static final int MAX = 60;

    static void save(Context c, JSONArray items) {
        prefs(c).edit().putString("items", items.toString()).apply();
        apply(c);
    }

    static void apply(Context c) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        SharedPreferences p = prefs(c);
        int old = p.getInt("count", 0);
        for (int i = 0; i < Math.max(old, MAX); i++) {
            PendingIntent pi = PendingIntent.getBroadcast(c, i, new Intent(c, AlarmReceiver.class), PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
            if (pi != null) { am.cancel(pi); pi.cancel(); }
        }
        int n = 0;
        try {
            JSONArray items = new JSONArray(p.getString("items", "[]"));
            long now = System.currentTimeMillis();
            boolean exact = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
            for (int k = 0; k < items.length() && n < MAX; k++) {
                JSONObject r = items.getJSONObject(k);
                long at = r.optLong("at", 0);
                if (at <= now) continue;
                Intent i = new Intent(c, AlarmReceiver.class)
                    .putExtra("title", r.optString("title", "Yliop"))
                    .putExtra("body", r.optString("body", ""))
                    .putExtra("hash", r.optString("hash", "today"));
                PendingIntent pi = PendingIntent.getBroadcast(c, n, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
                if (exact) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
                else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
                n++;
            }
        } catch (Exception ignored) { }
        p.edit().putInt("count", n).apply();
    }

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }
    private Scheduler() { }
}
