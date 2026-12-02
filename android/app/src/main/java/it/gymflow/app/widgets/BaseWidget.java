package it.gymflow.app.widgets;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import it.gymflow.app.WidgetsHelper;

/** Base dei tre widget: disegna con WidgetsHelper e si riaggiorna al cambio di data/ora/fuso (mezzanotte). */
abstract class BaseWidget extends AppWidgetProvider {
  abstract int kind();

  @Override
  public void onUpdate(Context context, AppWidgetManager mgr, int[] ids) {
    WidgetsHelper.update(context, mgr, ids, kind());
  }

  @Override
  public void onAppWidgetOptionsChanged(Context context, AppWidgetManager mgr, int id, Bundle newOptions) {
    WidgetsHelper.update(context, mgr, new int[] {id}, kind());
  }

  @Override
  public void onReceive(Context context, Intent intent) {
    super.onReceive(context, intent);
    if (intent != null && WidgetsHelper.isTimeChange(intent.getAction())) WidgetsHelper.updateKind(context, kind());
  }
}
