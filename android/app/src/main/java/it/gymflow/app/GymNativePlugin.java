package it.gymflow.app;

import android.graphics.Color;
import android.util.Log;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;

/** Ponte tra l'app web e Android: widget, barre di sistema, rotta di apertura (tocco su un widget). */
@CapacitorPlugin(name = "GymNative")
public class GymNativePlugin extends Plugin {

  /** Salva i dati per i widget e li ridisegna. json = stringa JSON prodotta da js/widgets.js */
  @PluginMethod
  public void updateWidgets(PluginCall call) {
    String json = call.getString("json", "");
    WidgetsHelper.save(getContext(), json);
    WidgetsHelper.refresh(getContext());
    call.resolve();
  }

  /** Rotta richiesta dal tocco su un widget (es. "home", "workout?routineId=ab"), poi viene azzerata. */
  @PluginMethod
  public void consumeRoute(PluginCall call) {
    JSObject o = new JSObject();
    String r = MainActivity.pendingRoute;
    MainActivity.pendingRoute = null;
    o.put("route", r == null ? "" : r);
    call.resolve(o);
  }

  /** Colore delle icone delle barre di sistema: light=true → icone scure (tema chiaro). */
  @PluginMethod
  public void setBars(PluginCall call) {
    final boolean light = Boolean.TRUE.equals(call.getBoolean("light", false));
    getActivity().runOnUiThread(() -> {
      WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getActivity().getWindow(), getActivity().getWindow().getDecorView());
      c.setAppearanceLightStatusBars(light);
      c.setAppearanceLightNavigationBars(light);
      call.resolve();
    });
  }

  /** Misure attuali delle barre / dell'incavo della fotocamera, in pixel CSS. */
  @PluginMethod
  public void getInsets(PluginCall call) {
    call.resolve(MainActivity.insetsJson());
  }

  // ------------------------------------------------------------------ recupero tra le serie (vedi RestTimer)

  /** Istanza viva del plugin: i receiver la usano per mandare gli eventi restAction / restDone all'app web. */
  private static volatile GymNativePlugin live;

  @Override
  public void load() {
    live = this;
  }

  @Override
  protected void handleOnDestroy() {
    if (live == this) live = null;
    super.handleOnDestroy();
  }

  /** Manda un evento all'app web, se la WebView e' viva (altrimenti l'app si risincronizza con restGet). */
  static void emit(String event, JSObject data) {
    GymNativePlugin p = live;
    if (p == null) return;
    try {
      p.notifyListeners(event, data);
    } catch (Throwable t) {
      Log.w("GymRest", "emit " + event + ": " + t);
    }
  }

  /**
   * restStart({ end, total, label, next, vibrate, sound, color, set?, sets? }): notifica con conto alla rovescia + allarme
   * di fine. set/sets (facoltativi, dalla 5.3) = prossima serie "set di sets" per la notifica.
   */
  @PluginMethod
  public void restStart(PluginCall call) {
    long end = (long) num(call, "end", 0);
    if (end <= 0) {
      call.reject("end mancante");
      return;
    }
    int total = (int) Math.round(num(call, "total", Math.ceil((end - System.currentTimeMillis()) / 1000.0)));
    int color = RestTimer.DEFAULT_COLOR;
    String hex = call.getString("color", "");
    if (hex != null && !hex.isEmpty()) {
      try {
        color = Color.parseColor(hex.trim());
      } catch (IllegalArgumentException ignored) {
      }
    }
    RestTimer.start(getContext(), end, total,
        call.getString("label", ""), call.getString("next", ""),
        (int) num(call, "set", 0), (int) num(call, "sets", 0),
        !Boolean.FALSE.equals(call.getBoolean("vibrate", true)),
        !Boolean.FALSE.equals(call.getBoolean("sound", true)),
        color);
    call.resolve(new JSObject());
  }

  /** restStop(): toglie notifica e allarme, senza vibrare. */
  @PluginMethod
  public void restStop(PluginCall call) {
    RestTimer.stop(getContext());
    call.resolve(new JSObject());
  }

  /** restGet() -> { active, over, end, total, label, next, set, sets } dallo stato salvato (over = recupero extra, 5.3.2). */
  @PluginMethod
  public void restGet(PluginCall call) {
    RestTimer.State s = RestTimer.get(getContext());
    JSObject o = new JSObject();
    o.put("active", s.active);
    o.put("over", s.active && s.over);
    o.put("end", s.end);
    o.put("total", s.total);
    o.put("label", s.label);
    o.put("next", s.next);
    o.put("set", s.set);
    o.put("sets", s.sets);
    call.resolve(o);
  }

  /** vibrate({ pattern }): come navigator.vibrate, numero o [vibra, pausa, vibra, ...] ms. */
  @PluginMethod
  public void vibrate(PluginCall call) {
    Object p = call.getData().opt("pattern");
    long[] timings = null;
    if (p instanceof Number) {
      long ms = clampMs(((Number) p).doubleValue());
      if (ms > 0) timings = new long[] {0, ms};
    } else if (p instanceof JSONArray) {
      JSONArray a = (JSONArray) p;
      int n = Math.min(a.length(), 64);
      if (n > 0) {
        // Android vuole [pausa, vibra, pausa, ...]: si aggiunge una pausa 0 davanti
        timings = new long[n + 1];
        for (int i = 0; i < n; i++) timings[i + 1] = clampMs(a.optDouble(i, 0));
      }
    }
    RestTimer.vibrate(getContext(), timings, false);
    call.resolve(new JSObject());
  }

  private static long clampMs(double v) {
    if (Double.isNaN(v) || v <= 0) return 0;
    return (long) Math.min(v, 10000);
  }

  /** Numero dai dati della chiamata (da JS arriva come Integer, Long o Double). */
  private static double num(PluginCall call, String name, double def) {
    Object v = call.getData().opt(name);
    if (v instanceof Number) return ((Number) v).doubleValue();
    if (v instanceof String) {
      try {
        return Double.parseDouble((String) v);
      } catch (NumberFormatException ignored) {
      }
    }
    return def;
  }
}
