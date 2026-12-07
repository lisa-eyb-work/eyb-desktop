/* Clock - the approved pixel clock card. */
EYB.widgets.register({
  id: 'clock',
  name: 'Clock',
  interval: 1000,
  update: function (el, api) {
    var d = api.now();
    var days = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
    api.paint(el, {
      title: 'CLOCK',
      right: days[d.getDay()],
      value: api.fmt.pad(d.getHours()) + ':' + api.fmt.pad(d.getMinutes()),
      sub: api.fmt.pad(d.getDate()) + '/' + api.fmt.pad(d.getMonth() + 1) + '/' + d.getFullYear()
    });
  }
});
