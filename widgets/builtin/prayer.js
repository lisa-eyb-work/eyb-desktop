/* Prayer times - the next prayer and how long is left, computed offline from the
   sun's position (no network, no API key). Labels can be Arabic with
   {"labelLang": "ar"} in settings.json; the pixel font has no Arabic glyphs, so
   that switches the card to the system Arabic font. */
(function () {
  var AR = {
    fajr: 'الفجر', sunrise: 'الشروق', dhuhr: 'الظهر',
    asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء'
  };

  EYB.widgets.register({
    id: 'prayer',
    name: 'Prayer times',
    interval: 1000,
    update: function (el, api) {
      var ar = api.options.labelLang === 'ar';
      el.classList.toggle('ar', ar);
      var p = api.prayers();
      var place = (p && p.place) || (api.location() && api.location().label) || '--';

      if (!p || !p.next) {
        api.paint(el, {
          title: ar ? 'الصلاة' : 'PRAYER',
          right: place,
          value: '--:--',
          sub: ar ? 'لا يوجد موقع' : 'NO LOCATION'
        });
        return;
      }

      var when = new Date(p.next.time);
      var left = api.fmt.duration(when.getTime() - api.now().getTime());
      var name = ar ? (AR[p.next.name] || p.next.name) : String(p.next.name).toUpperCase();
      api.paint(el, {
        title: ar ? 'الصلاة' : 'PRAYER',
        right: place,
        value: api.fmt.time(when),
        sub: ar ? name + ' بعد ' + left : name + ' IN ' + left
      });
    }
  });
})();
