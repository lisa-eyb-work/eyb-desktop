/* The smallest useful widget: one card, drawn once a minute.
   Copy this file into widgets/builtin/ and add its id to the enabled list in
   settings.json ("widgets": { "enabled": [..., "hello"] }). */
EYB.widgets.register({
  id: 'hello',
  name: 'Hello world (example)',
  interval: 60000,
  update: function (el, api) {
    api.paint(el, {
      title: 'HELLO',
      right: 'EYB',
      value: 'WORLD',
      sub: 'FROM A WIDGET'
    });
  }
});
