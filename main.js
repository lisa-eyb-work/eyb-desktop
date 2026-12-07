'use strict';

/* Entry point. Everything lives under src/ so the platform-specific parts can be
   swapped per OS; see src/platform/. */
require('./src/main/app').start();
