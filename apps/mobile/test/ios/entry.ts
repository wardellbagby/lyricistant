import { createComponent } from '@mobile-app/AppComponent';
import { startApp } from '@mobile-app/start';
import { InMemoryLyricsStorage } from './InMemoryLyricsStorage';

// The entry point of the bundle the iOS UI tests serve to a browser. It's the
// mobile app, with lyrics kept in memory since there's no native storage here.
startApp(
  createComponent((component) => {
    component.registerSingleton<InMemoryLyricsStorage>();
    return { lyricsStorage: () => component.get<InMemoryLyricsStorage>() };
  }),
);
