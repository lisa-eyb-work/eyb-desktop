'use strict';

/* Tiny shared flags between the tray menu and the app lifecycle. Keeping them in
   one module stops the two from importing each other. */
module.exports = { layoutMode: false };
