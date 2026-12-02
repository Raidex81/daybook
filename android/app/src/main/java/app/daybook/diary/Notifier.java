package app.daybook.diary;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

/** Shows a Yliop notification. On the lock screen only "Yliop — you have a reminder" is visible. */
final class Notifier {
    static final String CHANNEL = "reminders";

    static void show(Context c, String title, String body, String hash) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null)
            nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Lembretes", NotificationManager.IMPORTANCE_HIGH));
        String h = hash != null && hash.matches("[a-z]{2,20}") ? hash : "today";
        Intent open = new Intent(c, MainActivity.class).putExtra("hash", h).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int id = (title + "|" + body).hashCode();
        PendingIntent pi = PendingIntent.getActivity(c, id, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        title = title.length() > 120 ? title.substring(0, 120) : title;
        body = body.length() > 300 ? body.substring(0, 300) : body;
        NotificationCompat.Builder pub = new NotificationCompat.Builder(c, CHANNEL)
            .setSmallIcon(android.R.drawable.ic_popup_reminder).setContentTitle("Yliop").setContentText("Tens um lembrete");
        NotificationCompat.Builder n = new NotificationCompat.Builder(c, CHANNEL)
            .setSmallIcon(android.R.drawable.ic_popup_reminder)
            .setContentTitle(title).setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE).setPublicVersion(pub.build())
            .setAutoCancel(true).setContentIntent(pi);
        try { NotificationManagerCompat.from(c).notify(id, n.build()); } catch (SecurityException ignored) { }
    }

    private Notifier() { }
}
