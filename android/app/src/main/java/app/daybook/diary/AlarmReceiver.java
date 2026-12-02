package app.daybook.diary;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** A scheduled reminder is due: show it. (Not exported: only the system alarm for this app can send it.) */
public class AlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        String title = i.getStringExtra("title");
        if (title == null) return;
        Notifier.show(c, title, String.valueOf(i.getStringExtra("body")), i.getStringExtra("hash"));
    }
}
