package it.gymflow.app;

import android.annotation.SuppressLint;
import android.content.Context;
import android.content.res.Resources;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.DashPathEffect;
import android.graphics.LinearGradient;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.os.Build;
import android.text.TextPaint;
import android.util.DisplayMetrics;
import androidx.core.graphics.PathParser;
import it.gymflow.app.WidgetsHelper.Day;
import it.gymflow.app.WidgetsHelper.Model;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Disegno dei widget nello stile dell'app (v5 "Liquid"): font Geist, Spotlight col gradiente dell'accento, card piene,
 * stesse icone. Ogni widget e' un'immagine disegnata sulla misura vera del widget, cosi' e' identica su ogni telefono.
 * Tutte le misure sono in dp. I colori arrivano dall'app (js/widgets.js -> Theme.palette); se mancano si usa "Blu notte".
 */
@SuppressLint("RestrictedApi")   // PathParser di androidx: legge i tracciati SVG delle icone
final class WidgetArt {
  private WidgetArt() {}

  // ------------------------------------------------------------------ colori

  static final class Pal {
    boolean dark;
    int a, a2, light, on, text, btn;                       // accento
    int card, fg, fg2, fg3, fill, fillStrong;              // neutri (gli stessi token di css/core.css)

    static Pal of(JSONObject look, boolean dark) {
      JSONObject o = look == null ? null : look.optJSONObject(dark ? "dark" : "light");
      Pal p = new Pal();
      p.dark = dark;
      p.a = col(o, "a", dark ? 0xFF3B6FF0 : 0xFF1D4ED8);
      p.a2 = col(o, "a2", dark ? 0xFF6366F1 : 0xFF4F46E5);
      p.light = col(o, "l", 0xFF78A0FF);
      p.on = col(o, "on", 0xFFFFFFFF);
      p.text = col(o, "t", dark ? 0xFF638CF3 : 0xFF1D4ED8);
      p.btn = col(o, "b", dark ? 0xFF3767DF : 0xFF1D4ED8);
      p.card = dark ? 0xFF141416 : 0xFFFFFFFF;
      p.fg = dark ? 0xFFF5F5F7 : 0xFF0B0B0F;
      p.fg2 = dark ? 0xFF8E8E93 : 0xFF6E6E73;
      p.fg3 = dark ? 0xFF6E6E73 : 0xFF98989D;
      p.fill = dark ? 0x3D767680 : 0x1F767680;
      p.fillStrong = dark ? 0x73767680 : 0x4D767680;
      return p;
    }

    private static int col(JSONObject o, String k, int def) {
      try {
        return o == null || o.optString(k).isEmpty() ? def : Color.parseColor(o.optString(k));
      } catch (RuntimeException e) {
        return def;
      }
    }
  }

  private static int alpha(int c, float a) {
    return (c & 0xFFFFFF) | (Math.round(Color.alpha(c) * a) << 24);
  }

  // ------------------------------------------------------------------ font

  private static final Typeface[] FONT = new Typeface[3];

  /** 0 = medio, 1 = semigrassetto, 2 = grassetto */
  private static Typeface font(Context ctx, int w) {
    if (FONT[w] == null) {
      try {
        FONT[w] = Typeface.createFromAsset(ctx.getAssets(), "widget/geist-" + (w == 0 ? 500 : w == 1 ? 600 : 700) + ".ttf");
      } catch (RuntimeException e) {
        FONT[w] = Typeface.create("sans-serif-medium", w == 2 ? Typeface.BOLD : Typeface.NORMAL);
      }
    }
    return FONT[w];
  }

  // ------------------------------------------------------------------ tela

  /** Una tela in dp con gli strumenti di disegno comuni. */
  private static final class Pen {
    final Context ctx;
    final Bitmap bmp;
    final Canvas c;
    final float w, h, r;
    final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.DITHER_FLAG);
    final TextPaint t = new TextPaint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG | Paint.LINEAR_TEXT_FLAG);

    Pen(Context ctx, float w, float h) {
      this.ctx = ctx;
      this.w = w;
      this.h = h;
      DisplayMetrics dm = ctx.getResources().getDisplayMetrics();
      // Android accetta al massimo 1,5 schermi di immagini per widget, e qui sono due: ognuna resta sotto 0,6 schermi
      float max = Math.min(1_300_000f, .6f * dm.widthPixels * dm.heightPixels);
      float d = Math.min(Math.min(dm.density, 3f), (float) Math.sqrt(max / (w * h)));
      bmp = Bitmap.createBitmap(Math.max(1, Math.round(w * d)), Math.max(1, Math.round(h * d)), Bitmap.Config.ARGB_8888);
      c = new Canvas(bmp);
      c.scale(bmp.getWidth() / w, bmp.getHeight() / h);
      r = radius(ctx);
    }

    static float radius(Context ctx) {
      // Android 12+ arrotonda da solo i widget: si usa lo stesso raggio del telefono, se e' ragionevole
      if (Build.VERSION.SDK_INT >= 31) {
        try {
          Resources res = ctx.getResources();
          float v = res.getDimension(android.R.dimen.system_app_widget_background_radius) / res.getDisplayMetrics().density;
          if (v >= 14 && v <= 40) return v;
        } catch (RuntimeException ignored) {
          // dimensione non disponibile: raggio dell'app
        }
      }
      return 26;
    }

    Paint fill(int color) {
      p.reset();
      p.setAntiAlias(true);
      p.setDither(true);
      p.setColor(color);
      return p;
    }

    Paint stroke(int color, float sw) {
      fill(color);
      p.setStyle(Paint.Style.STROKE);
      p.setStrokeWidth(sw);
      p.setStrokeCap(Paint.Cap.ROUND);
      p.setStrokeJoin(Paint.Join.ROUND);
      return p;
    }

    void rr(float x, float y, float ww, float hh, float rad, Paint pp) {
      c.drawRoundRect(new RectF(x, y, x + ww, y + hh), rad, rad, pp);
    }

    TextPaint type(float size, int weight, int color, float tracking) {
      t.setTypeface(font(ctx, weight));
      t.setTextSize(size);
      t.setColor(color);
      t.setLetterSpacing(tracking);
      return t;
    }

    /** testo su una riga, con i puntini se non ci sta; ritorna la larghezza usata */
    float text(String s, float x, float base, float max) {
      if (max <= 2 || s == null || s.isEmpty()) return 0;
      String q = s;
      for (int n = s.length(); n > 1 && t.measureText(q) > max; ) q = s.substring(0, --n).trim() + "…";
      c.drawText(q, x, base, t);
      return t.measureText(q);
    }

    void center(String s, float cx, float base) {
      c.drawText(s, cx - (t.measureText(s) - t.getLetterSpacing() * t.getTextSize()) / 2, base, t);
    }

    /** titolo che si rimpicciolisce finche' ci sta (mai sotto min) */
    float fit(String s, float size, float min, int color, float max) {
      while (size > min && type(size, 2, color, -.035f).measureText(s) > max) size -= .5f;
      type(size, 2, color, -.035f);
      return size;
    }

    /** didascalia che si rimpicciolisce un po' prima di finire nei puntini */
    void caption(String s, float size, int color, float x, float base, float max) {
      while (size > 10.5f && type(size, 0, color, -.01f).measureText(s) > max) size -= .25f;
      type(size, 0, color, -.01f);
      text(s, x, base, max);
    }

    /** linea di base che centra in verticale le maiuscole su cy */
    float mid(float cy) {
      return cy + t.getTextSize() * .355f;
    }
  }

  // ------------------------------------------------------------------ icone (stessi tracciati SVG dell'app, viewBox 24)

  static final String PLAY = "<path fill=\"currentColor\" d=\"M8 5.9v12.2a.9.9 0 0 0 1.4.75l9.2-6.1a.9.9 0 0 0 0-1.5L9.4 5.15A.9.9 0 0 0 8 5.9z\"/>";
  static final String CAL = "<rect x=\"4\" y=\"5\" width=\"16\" height=\"15.5\" rx=\"3.6\"/><path d=\"M4 10h16M8.5 3.4v3.2M15.5 3.4v3.2\"/>";
  static final String DUMBBELL = "<rect x=\"5.2\" y=\"6.4\" width=\"3\" height=\"11.2\" rx=\"1.3\"/><rect x=\"15.8\" y=\"6.4\" width=\"3\" height=\"11.2\" rx=\"1.3\"/><path d=\"M2.6 9.8v4.4M21.4 9.8v4.4M8.2 12h7.6\"/>";
  static final String CLOCK = "<circle cx=\"12\" cy=\"12\" r=\"8.2\"/><path d=\"M12 7.6V12l3 1.8\"/>";
  static final String CHECK = "<path d=\"M6.4 12.5l3.9 3.8 7.4-8.2\"/>";
  static final String PLUS = "<path d=\"M12 5.5v13M5.5 12h13\"/>";
  static final String ARROW = "<path d=\"M9.5 6l6 6-6 6\"/>";
  private static final String FLAME = "M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z";

  private static final Pattern EL = Pattern.compile("<(path|circle|rect|ellipse|line)\\b([^>]*)>");

  private static String str(String attrs, String k) {
    Matcher m = Pattern.compile("(?:^|\\s)" + k + "=\"([^\"]*)\"").matcher(attrs);
    return m.find() ? m.group(1) : "";
  }

  private static float num(String attrs, String k, float def) {
    try {
      String s = str(attrs, k);
      return s.isEmpty() ? def : Float.parseFloat(s);
    } catch (NumberFormatException e) {
      return def;
    }
  }

  private static Path shape(String tag, String at) {
    Path path = new Path();
    switch (tag) {
      case "path": return PathParser.createPathFromPathData(str(at, "d"));
      case "circle": path.addCircle(num(at, "cx", 0), num(at, "cy", 0), num(at, "r", 0), Path.Direction.CW); return path;
      case "ellipse": {
        float x = num(at, "cx", 0), y = num(at, "cy", 0), rx = num(at, "rx", 0), ry = num(at, "ry", 0);
        path.addOval(new RectF(x - rx, y - ry, x + rx, y + ry), Path.Direction.CW);
        return path;
      }
      case "line": path.moveTo(num(at, "x1", 0), num(at, "y1", 0)); path.lineTo(num(at, "x2", 0), num(at, "y2", 0)); return path;
      default: {
        float x = num(at, "x", 0), y = num(at, "y", 0), rx = num(at, "rx", 0);
        path.addRoundRect(new RectF(x, y, x + num(at, "width", 0), y + num(at, "height", 0)), rx, rx, Path.Direction.CW);
        return path;
      }
    }
  }

  private static void icon(Pen n, String svg, float cx, float cy, float size, int color, float sw) {
    n.c.save();
    n.c.translate(cx - size / 2, cy - size / 2);
    n.c.scale(size / 24, size / 24);
    Matcher m = EL.matcher(svg == null || svg.isEmpty() ? DUMBBELL : svg);
    while (m.find()) {
      String at = m.group(2);
      Path path;
      try {
        path = shape(m.group(1), at);
      } catch (RuntimeException e) {
        continue;                                                   // un tracciato strano non deve mai rompere il widget
      }
      if (path == null) continue;
      if (str(at, "fill").equals("currentColor")) n.c.drawPath(path, n.fill(color));
      n.c.drawPath(path, n.stroke(color, num(at, "stroke-width", sw)));
    }
    n.c.restore();
  }

  // ------------------------------------------------------------------ fondi

  private static Shader linear(float deg, float x, float y, float w, float h, int from, int to) {
    double a = Math.toRadians(deg);
    float sx = (float) Math.sin(a), sy = (float) -Math.cos(a), len = (Math.abs(w * sx) + Math.abs(h * sy)) / 2, cx = x + w / 2, cy = y + h / 2;
    return new LinearGradient(cx - sx * len, cy - sy * len, cx + sx * len, cy + sy * len, from, to, Shader.TileMode.CLAMP);
  }

  private static void glow(Pen n, Path clip, float cx, float cy, float rx, float ry, int color, float stop) {
    RadialGradient g = new RadialGradient(0, 0, 1, new int[] {color, color & 0xFFFFFF, color & 0xFFFFFF}, new float[] {0, stop, 1}, Shader.TileMode.CLAMP);
    Matrix m = new Matrix();
    m.setScale(rx, ry);
    m.postTranslate(cx, cy);
    g.setLocalMatrix(m);
    Paint p = n.fill(0xFF000000);
    p.setShader(g);
    n.c.drawPath(clip, p);
  }

  private static Path box(float x, float y, float w, float h, float r) {
    Path b = new Path();
    b.addRoundRect(new RectF(x, y, x + w, y + h), r, r, Path.Direction.CW);
    return b;
  }

  private static void edge(Pen n, Path b, int color) {
    n.c.save();
    n.c.clipPath(b);
    n.rr(0, 0, n.w, n.h, n.r, n.stroke(color, 1.4f));
    n.c.restore();
  }

  /** Spotlight dell'app: gradiente accento -> secondo colore, luce in alto a destra, velo chiaro in alto, archi di luce */
  private static void spot(Pen n, Pal q, float ax, float ay) {
    Path b = box(0, 0, n.w, n.h, n.r);
    Paint p = n.fill(0xFF000000);
    p.setShader(linear(150, 0, 0, n.w, n.h, q.a, q.a2));
    n.c.drawPath(b, p);
    glow(n, b, 0, n.h, n.w * .9f, n.h * .7f, alpha(q.a2, .85f), .7f);
    glow(n, b, n.w, 0, n.w * 1.1f, n.h * .8f, alpha(q.light, .55f), .58f);
    p = n.fill(0xFF000000);
    p.setShader(new LinearGradient(0, 0, 0, n.h * .42f, 0x29FFFFFF, 0x00FFFFFF, Shader.TileMode.CLAMP));
    n.c.drawPath(b, p);
    n.c.save();
    n.c.clipPath(b);
    for (int i = 0; i < 3; i++) n.c.drawCircle(ax, ay, 46 + 28 * i, n.stroke(alpha(q.on, .17f - .04f * i), 1.1f));
    n.c.restore();
    edge(n, b, 0x2EFFFFFF);
  }

  private static void card(Pen n, Pal q) {
    Path b = box(0, 0, n.w, n.h, n.r);
    n.c.drawPath(b, n.fill(q.card));
    if (q.dark) edge(n, b, 0x14FFFFFF);
  }

  /** dischetto / pillola semitrasparente dentro la Spotlight */
  private static void glassPill(Pen n, Pal q, float x, float y, float w, float h) {
    n.rr(x, y, w, h, h / 2, n.fill(alpha(q.on, .16f)));
    n.rr(x + .4f, y + .4f, w - .8f, h - .8f, h / 2, n.stroke(alpha(q.on, .24f), .8f));
  }

  // ------------------------------------------------------------------ 1) Prossimo allenamento

  static Bitmap next(Context ctx, Model m, Pal q, float w, float h) {
    Pen n = new Pen(ctx, w, h);
    String glyph = m.route.startsWith("workout") ? PLAY : m.cta.equals("Crea") ? PLUS : null;
    int on2 = alpha(q.on, .78f);
    if (h < 96) {
      nextRow(n, m, q, glyph, on2);
      return n.bmp;
    }

    // testata: occhiello, titolo, icona della scheda al centro degli archi
    float ri = 36, ax = w - 18 - ri / 2, ay = 16 + ri / 2, pad = 18, top = h < 130 ? 15 : 18, textMax = ax - ri / 2 - 10 - pad;
    spot(n, q, ax, ay);
    glassPill(n, q, ax - ri / 2, ay - ri / 2, ri, ri);
    icon(n, m.icon, ax, ay, 20, q.on, 1.6f);
    float ex = pad;
    if (m.active) {
      n.c.drawCircle(pad + 7, top + 7, 7, n.fill(alpha(q.on, .25f)));
      n.c.drawCircle(pad + 7, top + 7, 4, n.fill(q.on));
      ex += 20;
    } else if (m.doneToday) {
      n.c.drawCircle(pad + 7.5f, top + 7, 7.5f, n.fill(q.on));
      icon(n, CHECK, pad + 7.5f, top + 7, 12, buttonText(q), 3f);
      ex += 21;
    } else {
      icon(n, CAL, pad + 7, top + 7, 15, on2, 1.8f);
      ex += 20;
    }
    n.type(12, 1, alpha(q.on, .86f), .035f);
    n.text(m.label, ex, n.mid(top + 7), textMax - (ex - pad));

    boolean tall = h >= 178;
    float size = n.fit(m.title, tall ? 34 : h < 130 ? 27 : 31, 18, q.on, textMax);
    float y = top + 14 + (tall ? 12 : h < 130 ? 7 : 11) + size * .74f;
    n.text(m.title, pad - .5f, y, textMax);
    if (tall) nextTall(n, m, q, glyph, on2, pad, y);
    else nextShort(n, m, q, glyph, on2, pad, y);
    return n.bmp;
  }

  /** una riga sola: icona, titolo, pulsante */
  private static void nextRow(Pen n, Model m, Pal q, String glyph, int on2) {
    float w = n.w, h = n.h;
    spot(n, q, w - 40, h / 2);
    n.type(14.5f, 1, q.on, -.02f);
    float bw = n.t.measureText(m.cta) + (glyph == null ? 30 : 48), bh = Math.min(40, h - 18), bx = w - 14 - bw;
    boolean disc = w >= 230;
    float x = disc ? 14 + 38 + 11 : 18, max = bx - 10 - x;
    if (disc) {
      glassPill(n, q, 14, h / 2 - 19, 38, 38);
      icon(n, m.icon, 33, h / 2, 21, q.on, 1.6f);
    }
    button(n, q, m.cta, glyph, bx, (h - bh) / 2, bw, bh);
    n.fit(m.title, 20, 15, q.on, max);
    n.text(m.title, x, h / 2 + 15, max);
    n.type(11.5f, 1, on2, .02f);
    n.text(m.label, x, h / 2 - 7, max);
  }

  /** 4x2 basso: dettagli a sinistra, pulsante a destra */
  private static void nextShort(Pen n, Model m, Pal q, String glyph, int on2, float pad, float y) {
    float w = n.w, h = n.h;
    n.type(14.5f, 1, q.on, -.02f);
    float bh = Math.min(42, h * .36f), bw = n.t.measureText(m.cta) + (glyph == null ? 34 : 52), bx = w - 14 - bw, by = h - 14 - bh;
    button(n, q, m.cta, glyph, bx, by, bw, bh);
    n.type(13.5f, 0, on2, -.01f);
    float max = bx - 12 - pad, b0 = h - 18;
    int cut = m.sub.indexOf(" · ");
    if (cut > 0 && n.t.measureText(m.sub) > max) {                  // non ci sta: due righe
      if (b0 - 17 > y + 14) n.text(m.sub.substring(0, cut), pad, b0 - 17, max);
      n.text(m.sub.substring(cut + 3), pad, b0, max);
    } else {
      n.text(m.sub, pad, n.mid(by + bh / 2), max);
    }
  }

  /** alto: pastiglie, esercizi se c'e' posto, pulsante largo come nella Home */
  private static void nextTall(Pen n, Model m, Pal q, String glyph, int on2, float pad, float y) {
    float w = n.w, h = n.h, bh = 46, by = h - 16 - bh, cy = y + 16;
    button(n, q, m.cta, glyph, 16, by, w - 32, bh);
    if (m.count <= 0 || by - y < 54) {
      n.type(14.5f, 0, on2, -.01f);
      n.text(m.sub, pad, y + 23, w - pad * 2);
      return;
    }
    float cx = pad + chip(n, q, DUMBBELL, m.count + (m.count == 1 ? " esercizio" : " esercizi"), pad, cy) + 7;
    if (m.mins > 0 && cx + 88 < w) chip(n, q, CLOCK, "~" + m.mins + " min", cx, cy);
    cy += 36;
    int rows = Math.max(0, Math.min(m.ex.length, (int) ((by - 8 - cy) / 32)));
    if (rows == 0) return;
    float gap = Math.min(42, (by - 8 - cy) / rows);
    cy += (by - 8 - cy - gap * rows) / 2;
    for (int i = 0; i < rows; i++) {
      float ly = cy + gap * i, b = ly + gap / 2;
      if (i > 0) n.c.drawLine(pad, ly, w - pad, ly, n.stroke(alpha(q.on, .16f), .8f));
      n.type(14, 0, on2, -.01f);
      float dw = n.t.measureText(m.ex[i][1]);
      n.text(m.ex[i][1], w - pad - dw, n.mid(b), dw + 1);
      n.type(14.5f, 1, q.on, -.018f);
      n.text(m.ex[i][0], pad, n.mid(b), w - pad * 2 - dw - 14);
    }
  }

  private static float chip(Pen n, Pal q, String ic, String s, float x, float y) {
    n.type(12.5f, 1, q.on, -.01f);
    float w = n.t.measureText(s) + 40;
    glassPill(n, q, x, y, w, 28);
    icon(n, ic, x + 18, y + 14, 15, q.on, 1.8f);
    n.text(s, x + 29, n.mid(y + 14), w);
    return w;
  }

  /** scritta d'accento dentro il pulsante pieno, sempre leggibile */
  private static int buttonText(Pal q) {
    return q.on == 0xFFFFFFFF ? q.btn : q.a;
  }

  private static void button(Pen n, Pal q, String s, String glyph, float x, float y, float w, float h) {
    n.rr(x, y + 4, w, h - 1, h / 2, n.fill(0x12000000));
    n.rr(x, y + 1.5f, w, h, h / 2, n.fill(0x14000000));
    n.rr(x, y, w, h, h / 2, n.fill(q.on));
    int c = buttonText(q);
    n.type(h >= 44 ? 16 : 14.5f, 1, c, -.02f);
    float g = glyph == null ? 0 : 21, x0 = x + (w - n.t.measureText(s) - g) / 2;
    if (glyph != null) icon(n, glyph, x0 + 7, y + h / 2, 16, c, glyph.equals(PLAY) ? 1.2f : 2.4f);
    n.text(s, x0 + g, n.mid(y + h / 2), w);
  }

  // ------------------------------------------------------------------ 2) Costanza

  static Bitmap streak(Context ctx, Model m, Pal q, float w, float h) {
    Pen n = new Pen(ctx, w, h);
    card(n, q);
    float pad = Math.min(18, Math.max(14, w * .105f));
    boolean on = m.streak > 0, small = h < 138, wide = w >= 220;
    float fs = small ? Math.min(38, h * .33f) : h < 190 ? 40 : 46, bar = 6, by = h - pad - bar;

    // fiamma piena nel quadratino d'accento
    Path sq = box(pad, pad, fs, fs, fs * .31f);
    n.c.drawPath(sq, n.fill(on ? alpha(q.a, q.dark ? .2f : .13f) : q.fill));
    if (on) glow(n, sq, pad + fs / 2, pad + fs / 2, fs * .5f, fs * .5f, alpha(q.a, .42f), .95f);
    float is = fs * .52f;
    int fc = on ? (q.dark ? q.text : q.a) : q.fg3;
    n.c.save();
    n.c.translate(pad + (fs - is) / 2, pad + (fs - is) / 2);
    n.c.scale(is / 24, is / 24);
    Path f = PathParser.createPathFromPathData(FLAME);
    if (on) n.c.drawPath(f, n.fill(fc));
    n.c.drawPath(f, n.stroke(fc, 1.8f));
    n.c.restore();

    String num = String.valueOf(m.streak);
    String cap = !on ? (w < 140 ? "Inizia oggi" : "Allenati per iniziare") : m.streak == 1 ? "settimana di fila" : "settimane di fila";
    if (small || wide) {                                            // numero accanto alla fiamma, come nella Home
      float x = pad + fs + 12, max = w - x - pad, ns = Math.min(wide ? 40 : 34, fs * .92f);
      n.fit(num, ns, 18, q.fg, max);
      if (max < 120) {                                              // quadrato piccolo: la scritta va sotto
        n.text(num, x, n.mid(pad + fs / 2), max);
        n.caption(cap, 12.5f, q.fg2, pad, (pad + fs + by) / 2 + 4.4f, w - pad * 2);
      } else {
        n.text(num, x, pad + fs * .56f, max);
        n.caption(cap, 13, q.fg2, x, pad + fs * .98f, max);
      }
    } else {                                                        // quadrato: fiamma in alto, numero grande in basso
      float cb = by - 13, room = cb - 17 - (pad + fs) - 9;          // spazio vero per le cifre (alte .71 del corpo)
      n.fit(num, Math.max(24, Math.min(58, room / .71f)), 20, q.fg, w - pad * 2);
      n.text(num, pad - 1.5f, cb - 17, w - pad * 2);
      n.caption(cap, 13, q.fg2, pad, cb, w - pad * 2);
    }

    // otto tacche: si accendono con le settimane di fila
    int lit = Math.min(8, m.streak);
    float g = 4.5f, tw = (w - pad * 2 - g * 7) / 8;
    for (int i = 0; i < 8; i++) n.rr(pad + i * (tw + g), by, tw, bar, bar / 2, n.fill(i >= 8 - lit ? q.a : q.fill));
    return n.bmp;
  }

  // ------------------------------------------------------------------ 3) Settimana

  private static final String[] LET = {"L", "M", "M", "G", "V", "S", "D"};

  static Bitmap week(Context ctx, Model m, Pal q, float w, float h) {
    Pen n = new Pen(ctx, w, h);
    card(n, q);
    boolean low = h < 130, extra = h >= 196;                        // molto alto: sotto c'e' il prossimo allenamento
    float pad = 18, side = 11, top = low ? 13 : 16;

    // testata: titolo + "1 di 3"
    n.type(15.5f, 1, q.fg, -.02f);
    float b = n.mid(top + 8);
    n.text("Questa settimana", pad, b, w * .6f);
    if (m.weekGoal > 0) {
      String a = String.valueOf(m.weekDone), z = " di " + m.weekGoal;
      n.type(14, 0, q.fg2, -.01f);
      float zw = n.t.measureText(z);
      n.text(z, w - pad - zw, b, zw + 1);
      n.type(14, 2, m.weekDone >= m.weekGoal ? q.text : q.fg, -.01f);
      float aw = n.t.measureText(a);
      n.text(a, w - pad - zw - aw, b, aw + 1);
    } else {
      String s = m.weekDone == 0 ? "Nessun piano" : m.weekDone + (m.weekDone == 1 ? " fatto" : " fatti");
      n.type(13, 0, q.fg2, -.01f);
      float sw = n.t.measureText(s);
      n.text(s, w - pad - sw, b, sw + 1);
    }

    float y0 = top + 16 + (low ? 5 : 10), y1 = extra ? h - 82 : h - (low ? 8 : 13), cw = (w - side * 2) / 7;
    float dd = Math.min(Math.min(38, cw - 5), y1 - y0 - 35), ch = Math.min(y1 - y0, dd + 37), cy0 = y0 + (y1 - y0 - ch) / 2;
    for (int i = 0; i < 7; i++) day(n, q, m.days[i], LET[i], side + cw * (i + .5f), cy0, cw, ch, dd);
    if (!extra) return n.bmp;

    float ry = h - 74, rh = 62;
    n.rr(12, ry, w - 24, rh, 18, n.fill(q.fill));
    n.c.drawCircle(43, ry + rh / 2, 19, n.fill(alpha(q.a, q.dark ? .24f : .13f)));
    icon(n, m.icon, 43, ry + rh / 2, 21, q.text, 1.6f);
    n.type(11.5f, 1, q.fg2, .03f);
    n.text(m.label, 74, ry + 25, w - 74 - 46);
    n.type(16.5f, 1, q.fg, -.022f);
    n.text(m.title, 74, ry + 45, w - 74 - 46);
    icon(n, ARROW, w - 30, ry + rh / 2, 18, q.fg3, 2f);
    return n.bmp;
  }

  private static void day(Pen n, Pal q, Day d, String letter, float cx, float top, float cw, float ch, float dd) {
    float pw = Math.min(cw - 2, dd + 10), dy = top + ch - 6 - dd / 2, r = dd / 2;
    if (d.today) n.rr(cx - pw / 2, top, pw, ch, pw / 2, n.fill(q.fill));
    n.type(12, d.today ? 2 : 1, d.today ? q.text : q.fg3, .02f);
    n.center(letter, cx, n.mid(top + 14));
    String num = String.valueOf(d.dom);
    float ts = dd * .41f;
    if (d.state == Day.DONE) {                                      // fatto: disco col gradiente del marchio + spunta
      Paint p = n.fill(0xFF000000);
      p.setShader(linear(135, cx - r, dy - r, dd, dd, q.a, q.a2));
      n.c.drawCircle(cx, dy, r, p);
      p = n.fill(0xFF000000);
      p.setShader(new LinearGradient(0, dy - r, 0, dy + dd * .05f, 0x33FFFFFF, 0x00FFFFFF, Shader.TileMode.CLAMP));
      n.c.drawCircle(cx, dy, r, p);
      icon(n, CHECK, cx, dy, dd * .53f, q.on, 2.8f);
    } else if (d.planned && !d.past) {                              // in programma: anello d'accento
      n.c.drawCircle(cx, dy, r - .8f, n.stroke(alpha(q.a, .8f), 1.7f));
      n.type(ts, 1, q.text, -.01f);
      n.center(num, cx, n.mid(dy));
    } else if (d.state == Day.MISSED) {                             // saltato: anello tratteggiato tenue
      Paint p = n.stroke(q.fillStrong, 1.5f);
      p.setStrokeCap(Paint.Cap.BUTT);
      float len = (float) (Math.PI * (dd - 1.6f) / 14);
      p.setPathEffect(new DashPathEffect(new float[] {len * .55f, len * .45f}, 0));
      n.c.drawCircle(cx, dy, r - .8f, p);
      n.type(ts, 0, q.fg3, -.01f);
      n.center(num, cx, n.mid(dy));
    } else {                                                        // riposo
      n.type(ts, d.today ? 2 : 0, d.today ? q.fg : d.past ? q.fg3 : q.fg2, -.01f);
      n.center(num, cx, n.mid(dy));
    }
  }

  // ------------------------------------------------------------------ 4) Rank

  /** sagoma (assets/widget/body.json, generata da js/bodymap.js): [0] fronte, [1] retro; viewBox 724 x 1448 */
  private static final class Region {
    String muscle;
    boolean hair;
    Path path;
  }
  private static Region[][] BODY;
  private static Path[] EDGE;

  private static synchronized void loadBody(Context ctx) {
    if (BODY != null) return;
    Region[][] out = new Region[2][];
    Path[] edge = new Path[2];
    try (InputStream in = ctx.getAssets().open("widget/body.json")) {
      ByteArrayOutputStream buf = new ByteArrayOutputStream();
      byte[] b = new byte[16384];
      for (int k; (k = in.read(b)) > 0; ) buf.write(b, 0, k);
      JSONObject o = new JSONObject(buf.toString("UTF-8"));
      for (int s = 0; s < 2; s++) {
        JSONArray a = o.getJSONArray(s == 0 ? "front" : "back");
        out[s] = new Region[a.length()];
        for (int i = 0; i < a.length(); i++) {
          JSONArray r = a.getJSONArray(i);
          Region g = new Region();
          g.muscle = r.getString(0);
          g.hair = r.getString(1).equals("hair");
          g.path = PathParser.createPathFromPathData(r.getString(2));
          out[s][i] = g;
        }
        edge[s] = PathParser.createPathFromPathData(o.getString(s == 0 ? "borderFront" : "borderBack"));
      }
      EDGE = edge;
      BODY = out;
    } catch (Exception e) {
      BODY = new Region[2][0];                                      // senza sagoma il widget mostra solo il rank
      EDGE = new Path[2];
    }
  }

  /** una figura alta h (larga meta'), muscoli col gradiente del loro rank come nella pagina Rank */
  private static void figure(Pen n, Pal q, JSONObject body, int side, float x, float y, float h) {
    loadBody(n.ctx);
    float k = h / 1448;
    int base = q.dark ? 0xFF2D2D30 : 0xFFEDEDF0, edge = q.dark ? 0xFF434347 : 0xFFDEDEE2;
    n.c.save();
    n.c.translate(x - (side == 1 ? 724 * k : 0), y);
    n.c.scale(k, k);
    for (Region g : BODY[side]) {
      Paint p = n.fill(g.hair ? edge : base);
      JSONArray c = body == null || g.muscle.isEmpty() ? null : body.optJSONArray(g.muscle);
      if (c != null) {
        RectF r = new RectF();
        g.path.computeBounds(r, true);
        p.setShader(new LinearGradient(0, r.top, 0, r.bottom, hex(c.optString(0), base), hex(c.optString(1), base), Shader.TileMode.CLAMP));
      }
      n.c.drawPath(g.path, p);
    }
    if (EDGE[side] != null) n.c.drawPath(EDGE[side], n.stroke(edge, .9f / k));
    n.c.restore();
  }

  private static int hex(String s, int def) {
    try {
      return Color.parseColor(s);
    } catch (RuntimeException e) {
      return def;
    }
  }

  private static final String SHIELD = "M24 2.5 L43 9.6 c1.1 .4 1.8 1.4 1.8 2.6 V27 c0 12.4 -8.2 21.6 -19.6 26.2 a3.3 3.3 0 0 1 -2.4 0 C11.4 48.6 3.2 39.4 3.2 27 V12.2 c0 -1.2 .7 -2.2 1.8 -2.6 z";
  private static final String INNER = "M24 7.4 L39.4 13.2 V27 c0 9.9 -6.4 17.5 -15.4 21.4 C15 44.5 8.6 36.9 8.6 27 V13.2 z";
  private static final String SHINE = "M24 2.5 L43 9.6 c1.1 .4 1.8 1.4 1.8 2.6 V22 C34 18.5 16 18.5 3.2 24.5 V12.2 c0 -1.2 .7 -2.2 1.8 -2.6 z";
  private static final String CROWN = "M14.5 31.5 L12.6 19.8 l6.1 4.9 L24 16.4 l5.3 8.3 6.1 -4.9 -1.9 11.7 z";

  /** lo scudo di js/ranks.js (viewBox 48 x 56), largo w */
  private static void badge(Pen n, JSONObject rk, float x, float y, float w) {
    int c1 = hex(rk == null ? "" : rk.optString("c1"), 0xFFD6A574), c2 = hex(rk == null ? "" : rk.optString("c2"), 0xFF7A4B26), div = rk == null ? 0 : rk.optInt("div", 0);
    n.c.save();
    n.c.translate(x, y);
    n.c.scale(w / 48, w / 48);
    Path sh = PathParser.createPathFromPathData(SHIELD);
    Paint p = n.fill(0xFF000000);
    p.setShader(new LinearGradient(3, 2, 38, 54, c1, c2, Shader.TileMode.CLAMP));
    n.c.drawPath(sh, p);
    p = n.fill(0xFF000000);
    p.setShader(new LinearGradient(0, 2, 0, 24, 0x62FFFFFF, 0x00FFFFFF, Shader.TileMode.CLAMP));
    n.c.drawPath(PathParser.createPathFromPathData(SHINE), p);
    p = n.stroke(0xFF000000, 1.3f);
    p.setShader(new LinearGradient(0, 7, 0, 48, 0xB3FFFFFF, 0x1FFFFFFF, Shader.TileMode.CLAMP));
    n.c.drawPath(PathParser.createPathFromPathData(INNER), p);
    n.c.drawPath(sh, n.stroke(alpha(c2, .55f), 1));
    if (div > 0) {
      n.type(div == 3 ? 14.5f : 16, 2, 0xFFFFFFFF, -.02f);
      n.t.setShadowLayer(1.2f, 0, .6f, 0x55000000);
      n.center(div == 3 ? "III" : div == 2 ? "II" : "I", 24, n.mid(28));
      n.t.clearShadowLayer();
    } else if (rk != null && !rk.optString("tier").equals("legno")) {
      n.c.drawPath(PathParser.createPathFromPathData(CROWN), n.fill(0xFFFFFFFF));
    } else {
      n.c.drawCircle(24, 28, 8.2f, n.stroke(0xE6FFFFFF, 2));
      n.c.drawCircle(24, 28, 4.4f, n.stroke(0xBFFFFFFF, 1.8f));
      n.c.drawCircle(24, 28, 1.4f, n.fill(0xFFFFFFFF));
    }
    n.c.restore();
  }

  private static void progress(Pen n, Pal q, float x, float y, float w, float h, float v) {
    n.rr(x, y, w, h, h / 2, n.fill(q.fill));
    if (v <= 0) return;
    float ww = Math.max(h, w * Math.min(1, v));
    Paint p = n.fill(0xFF000000);
    p.setShader(new LinearGradient(x, 0, x + ww, 0, q.a, q.a2, Shader.TileMode.CLAMP));
    n.rr(x, y, ww, h, h / 2, p);
  }

  static Bitmap rank(Context ctx, Model m, Pal q, float w, float h) {
    Pen n = new Pen(ctx, w, h);
    card(n, q);
    JSONObject rk = m.rank, body = rk == null ? null : rk.optJSONObject("body");
    JSONArray top = rk == null ? null : rk.optJSONArray("top");
    float pad = Math.min(18, Math.max(14, w * .1f));
    String name = m.rankName(), next = rk == null ? "Apri l'app" : m.rankMiss() > 0 ? m.rankMiss() + " pt per " + rk.optString("next") : "Livello massimo";
    float v = rk == null ? 0 : (float) rk.optDouble("p", 0);

    // figure a destra, se c'e' posto
    float right = w - pad;
    if (w >= 220 && h >= 96) {
      float fh = Math.min(h - 24, (w * .46f)), fw = fh / 2, gap = fw * .04f, x1 = w - pad + fw * .1f - fw, x0 = x1 - gap - fw, fy = (h - fh) / 2;
      boolean two = w >= 270 || fw < 62;
      if (two) figure(n, q, body, 0, x0, fy, fh);
      figure(n, q, body, two ? 1 : 0, x1, fy, fh);
      right = (two ? x0 : x1) - 8 + fw * .08f;
    }
    float max = right - pad;

    if (h < 130) {                                                  // basso: scudo e testo affiancati
      float bw = Math.min(38, h * .34f), bh = bw * 56 / 48, tx = pad + bw + 11, by = (h - 14 - bh) / 2 - 2;
      if (w < 180) {                                                // quadrato piccolo: scudo sopra, nome e barra sotto
        badge(n, rk, pad - 1, pad - 3, bw);
        n.fit(name, 19, 12, q.fg, max);
        n.text(name, pad - .5f, h - pad - 15, max);
        progress(n, q, pad, h - pad - 6, max, 6, v);
        return n.bmp;
      }
      badge(n, rk, pad, by, bw);
      n.type(12, 0, q.fg2, 0);
      n.text("Rank", tx, by + bh * .34f, max - (tx - pad));
      n.fit(name, 19, 12, q.fg, max - (tx - pad));
      n.text(name, tx, by + bh * .34f + 19, max - (tx - pad));
      progress(n, q, pad, h - pad - 6, max, 6, v);
      return n.bmp;
    }

    boolean rows = h >= 224 && top != null && top.length() > 0;
    float bw = h < 150 ? 38 : 46, bh = bw * 56 / 48, by = h - pad - 6;
    badge(n, rk, pad - 1, pad - 2, bw);
    n.type(12.5f, 1, q.fg2, 0);
    if (rows) {                                                     // alto: sotto ci sono i muscoli piu' forti
      float tx = pad + bw + 12;
      n.text("Rank atleta", tx, pad + bh * .38f, max - (tx - pad));
      n.fit(name, 25, 15, q.fg, max - (tx - pad));
      n.text(name, tx, pad + bh * .38f + 24, max - (tx - pad));
      float y0 = pad + bh + 10, y1 = by - 26, gap = Math.min(44, (y1 - y0) / top.length());
      y0 += (y1 - y0 - gap * top.length()) / 2;
      for (int i = 0; i < top.length(); i++) {
        JSONArray t = top.optJSONArray(i);
        float cy = y0 + gap * (i + .5f);
        Paint p = n.fill(0xFF000000);
        p.setShader(new LinearGradient(0, cy - 5, 0, cy + 5, hex(t.optString(2), q.a), hex(t.optString(3), q.a2), Shader.TileMode.CLAMP));
        n.c.drawCircle(pad + 5, cy, 5, p);
        n.caption(t.optString(1), 13, q.fg2, 0, -99, 99);
        float rw = n.t.measureText(t.optString(1));
        n.text(t.optString(1), right - rw, n.mid(cy), rw + 1);
        n.type(14, 1, q.fg, -.015f);
        n.text(t.optString(0), pad + 18, n.mid(cy), max - 18 - rw - 8);
      }
    } else {
      float cb = by - 13;
      n.caption(next, 12.5f, q.fg2, pad, cb, max);
      n.fit(name, Math.min(27, 17 + (h - 130) * .34f), 14, q.fg, max);
      n.text(name, pad - .5f, cb - 19, max);
      progress(n, q, pad, by, max, 6, v);
      return n.bmp;
    }
    n.caption(next, 12.5f, q.fg2, pad, by - 12, max);
    progress(n, q, pad, by, max, 6, v);
    return n.bmp;
  }

  // ------------------------------------------------------------------ 5) Volume

  private static final String PULSE = "<path d=\"M3.4 12.4h3.5l2.6-7 4.9 13.6 2.6-6.6h3.6\"/>";

  static Bitmap volume(Context ctx, Model m, Pal q, float w, float h) {
    Pen n = new Pen(ctx, w, h);
    card(n, q);
    float pad = Math.min(18, Math.max(14, w * .1f)), max = w - pad * 2;
    boolean low = h < 130, side = w >= 220 && h < 200;
    int tot = m.vol[7], hi = 1;
    for (int v : m.vol) hi = Math.max(hi, v);
    String num = String.format(Locale.ITALY, "%,d", tot);
    float left = side ? Math.min(w * .44f, 170) - pad : max;

    // testata
    icon(n, PULSE, pad + 8, pad + 7, 16, q.fg2, 2f);
    n.type(13, 1, q.fg2, -.005f);
    n.text("Volume", pad + 22, n.mid(pad + 7), left - 22);

    // numero grande + unita'
    n.type(13, 1, q.fg2, 0);
    float uw = n.t.measureText(m.unit) + 4, ns = n.fit(num, low ? 28 : side ? 34 : 32, 16, q.fg, left - uw);
    float ny = side ? (low ? h * .62f : h * .56f) : pad + 22 + ns * .78f;
    float nw = n.text(num, pad - 1, ny, left - uw);
    n.type(13, 1, q.fg2, 0);
    n.text(m.unit, pad + nw + 3, ny, uw);

    // variazione sulla scorsa settimana allo stesso punto
    String sub = tot == 0 ? "Da iniziare" : "questa settimana";
    if (m.volPct != null && m.volPct != 0) {
      boolean up = m.volPct > 0;
      String s = (up ? "+" : "−") + Math.abs(m.volPct) + "%";
      n.type(12.5f, 1, up ? q.text : q.fg2, -.01f);
      float cw = n.t.measureText(s) + 16, cy = side ? h - pad - 22 : ny + 10;
      if (side || h >= 150) {
        n.rr(pad, cy, cw, 22, 11, n.fill(up ? alpha(q.a, q.dark ? .24f : .12f) : q.fill));
        n.type(12.5f, 1, up ? q.text : q.fg2, -.01f);
        n.text(s, pad + 8, n.mid(cy + 11), cw);
        n.type(12.5f, 0, q.fg2, -.01f);
        if (left - cw - 7 > 50) n.text("vs scorsa", pad + cw + 7, n.mid(cy + 11), left - cw - 7);
      }
    } else if (side || h >= 150) {
      n.caption(sub, 12.5f, q.fg2, pad, side ? h - pad - 6 : ny + 22, left);
    }

    // colonne delle ultime 8 settimane: l'ultima (questa) col gradiente dell'accento
    float x0 = side ? pad + left + 14 : pad, cw = w - pad - x0, y1 = h - pad, y0 = side ? pad + 2 : ny + (h >= 150 ? 42 : 12);
    if (y1 - y0 < 14) return n.bmp;
    float g = side ? 7 : 5, bw = (cw - g * 7) / 8, r = Math.min(bw / 2, 7);
    for (int i = 0; i < 8; i++) {
      float bh = Math.max(Math.min(bw, 7), (y1 - y0) * m.vol[i] / hi), bx = x0 + i * (bw + g);
      Paint p = n.fill(m.vol[i] == 0 ? q.fill : alpha(q.a, q.dark ? .34f : .22f));
      if (i == 7 && m.vol[i] > 0) {
        p = n.fill(0xFF000000);
        p.setShader(new LinearGradient(0, y1 - bh, 0, y1, q.a2, q.a, Shader.TileMode.CLAMP));
      }
      n.rr(bx, y1 - bh, bw, bh, r, p);
    }
    return n.bmp;
  }
}
