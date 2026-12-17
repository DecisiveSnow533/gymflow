package it.gymflow.app.widgets;

import it.gymflow.app.WidgetsHelper;

/** Widget "Volume". */
public class VolumeWidget extends BaseWidget {
  @Override
  int kind() {
    return WidgetsHelper.KIND_VOLUME;
  }
}
