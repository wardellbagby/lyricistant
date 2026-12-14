if (module.hot) {
  module.hot.accept();
}

import { createComponent } from '@mobile-app/AppComponent';
import { startApp } from '@mobile-app/start';

startApp(createComponent());
