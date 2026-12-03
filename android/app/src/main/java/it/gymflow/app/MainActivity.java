package it.gymflow.app;

import android.content.Intent;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.JSObject;

public class MainActivity extends BridgeActivity {
  /** Rotta richiesta da un widget; letta una volta sola da GymNative.consumeRoute() */
  static volatile String pendingRoute;
  /** True mentre l'app e' visibile (tra onResume e onPause): a fine recupero decide se serve l'avviso "Recupero finito". */
  static volatile boolean inForeground;
  private static int insT, insR, insB, insL;     // pixel CSS
  private static boolean imeVisible;

  static JSObject insetsJson() {
    JSObject o = new JSObject();
    o.put("top", insT); o.put("right", insR); o.put("bottom", insB); o.put("left", insL); o.put("ime", imeVisible);
    return o;
  }

  @Override
  public void onCreate(Bundle savedInstanceState) {
    registerPlugin(GymNativePlugin.class);
    super.onCreate(savedInstanceState);
    readRoute(getIntent());
    setupBackButton();
    setupEdgeToEdge();
    hideScrollbars();
    // solo nelle versioni di prova: verifica che i layout dei widget si costruiscano (log "GymWidgetTest")
    if ((getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
      try { WidgetsHelper.selfTest(this); } catch (Throwable t) { android.util.Log.e("GymWidgetTest", "selfTest crashed: " + t); }
    }
  }

  @Override
  protected void onNewIntent(Intent intent) {
    super.onNewIntent(intent);
    setIntent(intent);
    readRoute(intent);
  }

  @Override
  public void onResume() {
    super.onResume();
    inForeground = true;
    RestTimer.onAppForeground(this);
    hideScrollbars();
    pushInsetsToWeb();
  }

  @Override
  public void onPause() {
    inForeground = false;
    super.onPause();
  }

  /** Tasto Indietro: prima lo gestisce l'app (chiude sheet, torna alla Home...), solo se non c'è altro va in secondo piano. */
  private void setupBackButton() {
    getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
      @Override
      public void handleOnBackPressed() {
        try {
          getBridge().getWebView().evaluateJavascript(
            "(function(){try{return window.GFBack?window.GFBack():false}catch(e){return false}})()",
            value -> { if (!"true".equals(value)) moveTaskToBack(true); });
        } catch (Throwable t) {
          moveTaskToBack(true);
        }
      }
    });
  }

  private void readRoute(Intent intent) {
    if (intent == null) return;
    String r = intent.getStringExtra(WidgetsHelper.EXTRA_ROUTE);
    if (r != null && !r.isEmpty()) pendingRoute = r;
  }

  /** Tutto schermo: l'app disegna anche sotto la barra di stato, la barra di navigazione e l'incavo della fotocamera. */
  private void setupEdgeToEdge() {
    final Window win = getWindow();
    WindowCompat.setDecorFitsSystemWindows(win, false);
    win.setStatusBarColor(Color.TRANSPARENT);
    win.setNavigationBarColor(Color.TRANSPARENT);
    win.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_NOTHING);   // la tastiera la gestiamo noi (padding)
    if (Build.VERSION.SDK_INT >= 28) win.getAttributes().layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
    if (Build.VERSION.SDK_INT >= 29) { win.setNavigationBarContrastEnforced(false); win.setStatusBarContrastEnforced(false); }

    final float density = getResources().getDisplayMetrics().density;
    ViewCompat.setOnApplyWindowInsetsListener(win.getDecorView(), (v, insets) -> {
      Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
      Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
      insT = Math.round(bars.top / density); insR = Math.round(bars.right / density);
      insB = Math.round(bars.bottom / density); insL = Math.round(bars.left / density);
      imeVisible = insets.isVisible(WindowInsetsCompat.Type.ime()) && ime.bottom > 0;
      // tastiera: si restringe l'area della pagina, così il campo in uso resta visibile
      WebView web = getBridge() != null ? getBridge().getWebView() : null;
      if (web != null) web.setPadding(0, 0, 0, imeVisible ? ime.bottom : 0);
      pushInsetsToWeb();
      return insets;
    });
    ViewCompat.requestApplyInsets(win.getDecorView());
  }

  private void pushInsetsToWeb() {
    if (getBridge() == null) return;
    final WebView web = getBridge().getWebView();
    if (web == null) return;
    final String js = "window.GFApplyInsets&&GFApplyInsets(" + insT + "," + insR + "," + insB + "," + insL + "," + imeVisible + ")";
    web.post(() -> web.evaluateJavascript(js, null));
  }

  /** Niente barre di scorrimento (verticale a destra, orizzontale in basso): le disegna il sistema sopra la pagina. */
  private void hideScrollbars() {
    if (getBridge() == null) return;
    WebView web = getBridge().getWebView();
    if (web == null) return;
    web.setVerticalScrollBarEnabled(false);
    web.setHorizontalScrollBarEnabled(false);
    web.setScrollBarStyle(View.SCROLLBARS_INSIDE_OVERLAY);
    web.setOverScrollMode(View.OVER_SCROLL_NEVER);
  }
}
