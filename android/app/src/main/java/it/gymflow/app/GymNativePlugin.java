package it.gymflow.app;

import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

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
}
