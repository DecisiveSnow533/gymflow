package it.gymflow.app.widgets;

import it.gymflow.app.WidgetsHelper;

/** Widget "Prossimo allenamento". */
public class NextWorkoutWidget extends BaseWidget {
  @Override
  int kind() {
    return WidgetsHelper.KIND_NEXT;
  }
}
