package it.gymflow.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

/** Pulsanti della notifica del recupero (−15 s, +15 s, Salta; nel recupero extra Chiudi = Salta) e allarme di fine recupero. Non esportato. */
public class RestReceiver extends BroadcastReceiver {
  @Override
  public void onReceive(Context context, Intent intent) {
    String a = intent == null ? null : intent.getAction();
    if (a == null) return;
    try {
      if (RestTimer.ACTION_END.equals(a)) RestTimer.onEnd(context);
      else RestTimer.onAction(context, a);
    } catch (Throwable t) {
      Log.e("GymRest", "receiver " + a + ": " + t);
    }
  }
}
