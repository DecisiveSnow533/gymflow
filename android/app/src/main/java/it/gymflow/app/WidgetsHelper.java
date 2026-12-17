package it.gymflow.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Bundle;
import android.util.Log;
import android.widget.RemoteViews;
import it.gymflow.app.widgets.NextWorkoutWidget;
import it.gymflow.app.widgets.RankWidget;
import it.gymflow.app.widgets.StreakWidget;
import it.gymflow.app.widgets.VolumeWidget;
import it.gymflow.app.widgets.WeekWidget;
import java.util.Calendar;
import java.util.GregorianCalendar;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Widget della Home (Prossimo allenamento, Costanza, Settimana, Rank, Volume).
 * L'app web manda un piccolo JSON (js/widgets.js) che qui viene salvato; TUTTI i calcoli dipendenti dalla data
 * (oggi, prossimo, settimana corrente, costanza) si fanno qui a ogni ridisegno, cosi' i widget restano corretti
 * dopo mezzanotte anche senza aprire l'app.
 *
 * Formato JSON: {"v":1,"name":"Marco",
 *   "schedule":{"1":{"id":"ab","name":"Push","time":"18:30","count":6,"mins":40}, ...},   // chiave = Date.getDay(), 0 = Dom
 *   "sessions":["2026-12-02", ...],                                                        // date locali yyyy-mm-dd, una per sessione
 *   "active":{"name":"Push","startedAt":1700000000000} | null,
 *   "look":{"mode":"auto","light":{...},"dark":{...}}}                                      // colori dell'app, vedi js/widgets.js
 */
public final class WidgetsHelper {
  private WidgetsHelper() {}

  private static final String TAG = "GymWidget";
  private static final String PREFS = "gymflow_widgets";
  private static final String KEY_JSON = "json";

  /** Nome della extra con cui i widget aprono l'app su una rotta (es. "home", "workout"). */
  public static final String EXTRA_ROUTE = "gf_route";

  public static final int KIND_NEXT = 0, KIND_STREAK = 1, KIND_WEEK = 2, KIND_RANK = 3, KIND_VOLUME = 4;
  private static final Class<?>[] PROVIDERS = {NextWorkoutWidget.class, StreakWidget.class, WeekWidget.class, RankWidget.class, VolumeWidget.class};

  // ------------------------------------------------------------------ API pubblica

  /** Salva la stringa JSON dei dati (SharedPreferences). */
  public static void save(Context ctx, String json) {
    ctx.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        .edit().putString(KEY_JSON, json == null ? "" : json).apply();
  }

  /** Ridisegna tutti i widget con i dati salvati. */
  public static void refresh(Context ctx) {
    for (int kind = 0; kind < PROVIDERS.length; kind++) updateKind(ctx, kind);
  }

  /** Ridisegna tutti i widget di un tipo. */
  public static void updateKind(Context ctx, int kind) {
    Context app = ctx.getApplicationContext();
    AppWidgetManager mgr = AppWidgetManager.getInstance(app);
    int[] ids = mgr.getAppWidgetIds(new ComponentName(app, PROVIDERS[kind]));
    if (ids != null && ids.length > 0) update(app, mgr, ids, kind);
  }

  /** Ridisegna i widget indicati (chiamata dai provider). */
  public static void update(Context ctx, AppWidgetManager mgr, int[] ids, int kind) {
    Context app = ctx.getApplicationContext();
    Model m = Model.compute(load(app), Calendar.getInstance());
    for (int id : ids) {
      try {
        float[] z = size(app, mgr.getAppWidgetOptions(id), kind);
        mgr.updateAppWidget(id, build(app, m, kind, z[0], z[1]));
      } catch (Throwable t) {
        Log.e(TAG, "update " + kind + "/" + id + ": " + t);
      }
    }
  }

  /** True se l'azione e' un cambio di data/ora/fuso (serve a ricalcolare "oggi"). */
  public static boolean isTimeChange(String action) {
    return Intent.ACTION_DATE_CHANGED.equals(action) || Intent.ACTION_TIME_CHANGED.equals(action)
        || Intent.ACTION_TIMEZONE_CHANGED.equals(action);
  }

  // ------------------------------------------------------------------ interno

  private static String load(Context ctx) {
    return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_JSON, "");
  }

  private static PendingIntent open(Context ctx, int requestCode, String route) {
    Intent i = new Intent(ctx, MainActivity.class)
        .putExtra(EXTRA_ROUTE, route == null ? "home" : route)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
    return PendingIntent.getActivity(ctx, requestCode, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
  }

  // ------------------------------------------------------------------ costruzione dei RemoteViews (disegno in WidgetArt)

  /** misura del widget in dp (verticale: larghezza minima x altezza massima; orizzontale: il contrario) */
  private static float[] size(Context ctx, Bundle o, int kind) {
    float w = 0, h = 0;
    if (o != null) {
      boolean land = ctx.getResources().getConfiguration().orientation == Configuration.ORIENTATION_LANDSCAPE;
      w = o.getInt(land ? AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH : AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
      h = o.getInt(land ? AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT : AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
    }
    if (w < 40 || h < 40) { w = kind == KIND_STREAK || kind == KIND_VOLUME ? 160 : 340; h = 160; }
    return new float[] {Math.min(w, 900), Math.min(h, 900)};
  }

  static RemoteViews build(Context ctx, Model m, int kind, float w, float h) {
    RemoteViews rv = new RemoteViews(ctx.getPackageName(), R.layout.widget_art);
    String mode = m.look == null ? "auto" : m.look.optString("mode", "auto");
    // tema "auto": due immagini, il telefono mostra quella giusta (alpha in values / values-night). Tema fisso: la stessa in entrambe.
    Bitmap light = mode.equals("dark") ? null : draw(ctx, m, kind, WidgetArt.Pal.of(m.look, false), w, h);
    Bitmap dark = mode.equals("light") ? light : draw(ctx, m, kind, WidgetArt.Pal.of(m.look, true), w, h);
    rv.setImageViewBitmap(R.id.w_light, light == null ? dark : light);
    rv.setImageViewBitmap(R.id.w_dark, dark);
    rv.setContentDescription(android.R.id.background, describe(m, kind));
    rv.setOnClickPendingIntent(android.R.id.background, open(ctx, 100 * (kind + 1), kind == KIND_NEXT ? m.route : kind == KIND_WEEK ? "plan" : kind == KIND_RANK ? "ranks" : "progress"));
    return rv;
  }

  static Bitmap draw(Context ctx, Model m, int kind, WidgetArt.Pal p, float w, float h) {
    switch (kind) {
      case KIND_NEXT: return WidgetArt.next(ctx, m, p, w, h);
      case KIND_STREAK: return WidgetArt.streak(ctx, m, p, w, h);
      case KIND_RANK: return WidgetArt.rank(ctx, m, p, w, h);
      case KIND_VOLUME: return WidgetArt.volume(ctx, m, p, w, h);
      default: return WidgetArt.week(ctx, m, p, w, h);
    }
  }

  /** testo per i lettori di schermo (il contenuto e' un'immagine) */
  private static String describe(Model m, int kind) {
    if (kind == KIND_NEXT) return m.label + ", " + m.title + (m.sub.isEmpty() ? "" : ", " + m.sub) + ". " + m.cta;
    if (kind == KIND_STREAK) return "Costanza: " + m.streak + (m.streak == 1 ? " settimana di fila" : " settimane di fila");
    if (kind == KIND_RANK) return "Rank atleta: " + m.rankName() + (m.rankMiss() > 0 ? ", mancano " + m.rankMiss() + " punti a " + m.rank.optString("next") : "");
    if (kind == KIND_VOLUME) return "Volume della settimana: " + m.vol[7] + " " + m.unit + (m.volPct == null ? "" : ", " + m.volPct + "% rispetto alla scorsa");
    StringBuilder sb = new StringBuilder("Questa settimana: " + m.weekDone + (m.weekGoal > 0 ? " di " + m.weekGoal : " fatti"));
    for (int i = 0; i < 7; i++) {
      if (m.days[i].state != Day.REST) sb.append(". ").append(DAY_FULL[(i + 1) % 7]).append(m.days[i].today ? " (oggi)" : "").append(": ").append(m.days[i].desc());
    }
    return sb.toString();
  }

  // ------------------------------------------------------------------ modello calcolato dal JSON

  static final String[] DAY_ABBR = {"Dom", "Lun", "Mar", "Mer", "Gio", "Ven", "Sab"};
  static final String[] DAY_FULL = {"Domenica", "Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato"};

  static final class Day {
    static final int REST = 0, DONE = 1, TODAY = 2, PLANNED = 3, MISSED = 4;
    int state = REST, dom;
    boolean today, planned, past;
    String desc() {
      switch (state) {
        case DONE: return "fatto";
        case TODAY: return planned ? "da fare oggi" : "riposo";
        case PLANNED: return "previsto";
        case MISSED: return "mancato";
        default: return "riposo";
      }
    }
  }

  static final class Entry {
    String id = "", name = "Allenamento", time = "", icon = "";
    int count, mins;
    String[][] ex = {};
  }

  static final class Model {
    // widget "Prossimo allenamento"
    String label = "", title = "", sub = "", cta = "", route = "home", icon = "";
    String[][] ex = {};          // primi esercizi: {nome, "4 x 8"}
    int count, mins;
    boolean active, doneToday;
    JSONObject look;             // colori e tema dell'app (Theme.palette)
    // widget "Rank": come arriva dall'app (js/widgets.js rank()), null se non c'e' ancora
    JSONObject rank;
    String rankName() { return rank == null ? "Nessun rank" : rank.optString("name", "Legno"); }
    int rankMiss() { return rank == null ? 0 : rank.optInt("miss", 0); }
    // widget "Volume": carico delle ultime 8 settimane (7 = questa) e variazione sulla scorsa allo stesso giorno
    final int[] vol = new int[8];
    Integer volPct;
    String unit = "kg";
    // widget "Costanza": settimane di fila e allenamenti fatti in quelle settimane (mostrati)
    int streak, runN;
    // widget "Settimana"
    int weekDone, weekGoal;
    final Day[] days = new Day[7];   // lunedi' -> domenica

    static Model compute(String json, Calendar nowIn) {
      Model m = new Model();
      for (int i = 0; i < 7; i++) m.days[i] = new Day();
      JSONObject root = null;
      try {
        if (json != null && !json.isEmpty()) root = new JSONObject(json);
      } catch (JSONException e) {
        Log.w(TAG, "json non valido: " + e);
      }
      if (root != null) { m.look = root.optJSONObject("look"); m.rank = root.optJSONObject("rank"); }
      if (root == null) {
        Calendar c0 = (Calendar) nowIn.clone();
        int t0 = (c0.get(Calendar.DAY_OF_WEEK) + 5) % 7;
        c0.add(Calendar.DAY_OF_MONTH, -t0);
        for (int i = 0; i < 7; i++) {
          m.days[i].dom = c0.get(Calendar.DAY_OF_MONTH); m.days[i].today = i == t0; m.days[i].past = i < t0;
          c0.add(Calendar.DAY_OF_MONTH, 1);
        }
        m.label = "GYMFLOW"; m.title = "Apri l'app"; m.sub = "per caricare il tuo piano"; m.cta = "Apri"; m.route = "home";
        return m;
      }

      Calendar now = (Calendar) nowIn.clone();
      now.set(Calendar.HOUR_OF_DAY, 12); now.set(Calendar.MINUTE, 0); now.set(Calendar.SECOND, 0); now.set(Calendar.MILLISECOND, 0);
      final String todayKey = key(now);
      final int todayDow = now.get(Calendar.DAY_OF_WEEK) - 1;      // 0 = Dom, come Date.getDay()

      // scheda per giorno della settimana (piano che si ripete) + eccezioni di un giorno preciso (yyyy-mm-dd; null = riposo)
      Entry[] sched = new Entry[7];
      JSONObject sch = root.optJSONObject("schedule");
      if (sch != null) {
        for (int d = 0; d < 7; d++) sched[d] = parseEntry(sch.optJSONObject(String.valueOf(d)));
      }
      final JSONObject ovr = root.optJSONObject("overrides");

      // sessioni: conteggio per giorno e settimane (lunedi') con almeno una sessione
      Map<String, Integer> perDay = new HashMap<>();
      Set<String> weeks = new HashSet<>();
      JSONArray ss = root.optJSONArray("sessions");
      if (ss != null) {
        for (int i = 0; i < ss.length(); i++) {
          String k = ss.optString(i, "");
          String wk = weekStartKey(k);
          if (wk == null) continue;
          Integer c = perDay.get(k);
          perDay.put(k, c == null ? 1 : c + 1);
          weeks.add(wk);
        }
      }

      // settimana corrente (lunedi' -> domenica)
      Calendar mon = (Calendar) now.clone();
      mon.add(Calendar.DAY_OF_MONTH, -((todayDow + 6) % 7));
      for (int i = 0; i < 7; i++) {
        Calendar c = (Calendar) mon.clone();
        c.add(Calendar.DAY_OF_MONTH, i);
        if (entryFor(sched, ovr, c) != null) m.weekGoal++;
        String k = key(c);
        Integer n = perDay.get(k);
        Day d = m.days[i];
        d.today = k.equals(todayKey); d.dom = c.get(Calendar.DAY_OF_MONTH); d.past = k.compareTo(todayKey) < 0; d.planned = entryFor(sched, ovr, c) != null;
        if (n != null && n > 0) { d.state = Day.DONE; m.weekDone += n; }
        else if (d.today) d.state = Day.TODAY;
        else if (entryFor(sched, ovr, c) != null) d.state = k.compareTo(todayKey) > 0 ? Day.PLANNED : Day.MISSED;
        else d.state = Day.REST;
      }

      // costanza: settimane consecutive con almeno una sessione, dalla corrente (o dalla precedente se ancora vuota)
      Calendar w = (Calendar) mon.clone();
      if (!weeks.contains(key(w))) w.add(Calendar.DAY_OF_MONTH, -7);
      while (weeks.contains(key(w)) && m.streak < 520) {
        m.streak++;
        for (int i = 0; i < 7; i++) { Calendar c = (Calendar) w.clone(); c.add(Calendar.DAY_OF_MONTH, i); Integer n = perDay.get(key(c)); if (n != null) m.runN += n; }
        w.add(Calendar.DAY_OF_MONTH, -7);
      }

      // volume: somma per settimana; il confronto con la scorsa si ferma allo stesso giorno (oggi compreso solo se ti sei gia' allenato)
      JSONObject vo = root.optJSONObject("vol"), vd = vo == null ? null : vo.optJSONObject("days");
      if (vd != null) {
        m.unit = vo.optString("unit", "kg");
        int prev = 0, upTo = (todayDow + 6) % 7 - (perDay.containsKey(todayKey) ? 0 : 1);
        for (int wk = 0; wk < 8; wk++) {
          for (int i = 0; i < 7; i++) {
            Calendar c = (Calendar) mon.clone();
            c.add(Calendar.DAY_OF_MONTH, (wk - 7) * 7 + i);
            int v = vd.optInt(key(c), 0);
            m.vol[wk] += v;
            if (wk == 6 && i <= upTo) prev += v;
          }
        }
        if (prev > 0 && m.vol[7] > 0) m.volPct = Math.round((m.vol[7] - prev) * 100f / prev);
      }

      // allenamento in corso
      JSONObject active = root.optJSONObject("active");
      Entry todayEntry = entryFor(sched, ovr, now);
      boolean doneToday = perDay.containsKey(todayKey);

      // prossimo allenamento (primo giorno futuro con scheda; fra 7 giorni e' lo stesso giorno della settimana prossima)
      Entry next = null; int nextDow = -1;
      for (int i = 1; i <= 21 && next == null; i++) {
        Calendar c = (Calendar) now.clone(); c.add(Calendar.DAY_OF_MONTH, i);
        Entry e = entryFor(sched, ovr, c);
        if (e != null) { next = e; nextDow = c.get(Calendar.DAY_OF_WEEK) - 1; }
      }
      String nextShort = next == null ? "" : DAY_ABBR[nextDow] + " · " + next.name + (next.time.isEmpty() ? "" : " · " + next.time);

      Entry shown = todayEntry != null ? todayEntry : next;
      if (shown != null) m.icon = shown.icon;
      m.active = active != null; m.doneToday = doneToday;
      if (active != null) {
        m.label = "IN CORSO";
        m.title = active.optString("name", "Allenamento");
        long at = active.optLong("startedAt", 0);
        if (at > 0) {
          Calendar s = Calendar.getInstance(); s.setTimeInMillis(at);
          m.sub = String.format(Locale.ITALY, "Iniziato alle %02d:%02d", s.get(Calendar.HOUR_OF_DAY), s.get(Calendar.MINUTE));
        } else m.sub = "Allenamento in corso";
        m.cta = "Riprendi"; m.route = "workout";
      } else if (doneToday) {
        m.label = "FATTO OGGI";
        m.title = todayEntry != null ? todayEntry.name : "Bel lavoro";
        m.sub = next != null ? "Prossimo: " + nextShort : "Riposa e recupera";
        m.cta = "Piano"; m.route = "plan";
      } else if (todayEntry != null) {
        m.label = "OGGI" + (todayEntry.time.isEmpty() ? "" : " · " + todayEntry.time);
        m.title = todayEntry.name;
        m.sub = detail(todayEntry); m.count = todayEntry.count; m.mins = todayEntry.mins; m.ex = todayEntry.ex;
        if (todayEntry.id.isEmpty()) { m.cta = "Piano"; m.route = "plan"; }
        else { m.cta = "Inizia"; m.route = "workout?routineId=" + Uri.encode(todayEntry.id); }
      } else if (next != null) {
        m.label = "PROSSIMO · " + DAY_ABBR[nextDow].toUpperCase(Locale.ITALY) + (next.time.isEmpty() ? "" : " " + next.time);
        m.title = next.name;
        m.sub = detail(next); m.count = next.count; m.mins = next.mins; m.ex = next.ex;
        m.cta = "Piano"; m.route = "plan";
      } else {
        m.label = "NESSUN PIANO";
        m.title = "Crea il tuo piano";
        m.sub = "Scegli giorni e schede";
        m.cta = "Crea"; m.route = "plan";
      }
      return m;
    }

    private static Entry parseEntry(JSONObject e) {
      if (e == null) return null;
      Entry en = new Entry();
      en.id = e.optString("id", ""); en.name = e.optString("name", "Allenamento");
      en.icon = e.optString("icon", "");
      JSONArray x = e.optJSONArray("ex");
      if (x != null) {
        en.ex = new String[x.length()][2];
        for (int i = 0; i < x.length(); i++) {
          JSONArray r = x.optJSONArray(i);
          en.ex[i][0] = r == null ? "" : r.optString(0); en.ex[i][1] = r == null ? "" : r.optString(1);
        }
      }
      en.time = e.optString("time", ""); en.count = e.optInt("count", 0); en.mins = e.optInt("mins", 0);
      return en;
    }

    /** Allenamento previsto in un giorno: l'eccezione di quella data (se c'è) altrimenti il piano settimanale. */
    private static Entry entryFor(Entry[] sched, JSONObject ovr, Calendar c) {
      String k = key(c);
      if (ovr != null && ovr.has(k)) return parseEntry(ovr.optJSONObject(k));   // null = riposo solo quel giorno
      return sched[c.get(Calendar.DAY_OF_WEEK) - 1];
    }

    private static String detail(Entry e) {
      StringBuilder sb = new StringBuilder();
      if (e.count > 0) sb.append(e.count).append(e.count == 1 ? " esercizio" : " esercizi");
      if (e.mins > 0) { if (sb.length() > 0) sb.append(" · "); sb.append("~").append(e.mins).append(" min"); }
      return sb.toString();
    }
  }

  // ------------------------------------------------------------------ date

  private static String key(Calendar c) {
    return String.format(Locale.US, "%04d-%02d-%02d", c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH));
  }

  /** Lunedi' (yyyy-mm-dd) della settimana della data indicata, null se la stringa non e' valida. */
  private static String weekStartKey(String ymd) {
    if (ymd == null || ymd.length() < 10) return null;
    try {
      int y = Integer.parseInt(ymd.substring(0, 4)), mo = Integer.parseInt(ymd.substring(5, 7)), d = Integer.parseInt(ymd.substring(8, 10));
      Calendar c = new GregorianCalendar(y, mo - 1, d, 12, 0, 0);
      c.add(Calendar.DAY_OF_MONTH, -((c.get(Calendar.DAY_OF_WEEK) + 5) % 7));
      return key(c);
    } catch (NumberFormatException e) {
      return null;
    }
  }
}
