package it.gymflow.app.widgets;

import it.gymflow.app.WidgetsHelper;

/** Widget "Settimana". */
public class WeekWidget extends BaseWidget {
  @Override
  int kind() {
    return WidgetsHelper.KIND_WEEK;
  }
}
