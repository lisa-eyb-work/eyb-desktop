/* Weather - current conditions from Open-Meteo, which needs no account and no API
   key. The last good reading is cached on disk, so the card keeps showing
   something when the machine is offline (the sub-line says so). */
(function () {
  var AR = {
    'CLEAR': 'صافي', 'MAINLY CLEAR': 'صافي غالباً', 'PARTLY CLOUDY': 'غائم جزئياً',
    'OVERCAST': 'غائم', 'FOG': 'شبورة', 'FROST FOG': 'شبورة جليدية',
    'LIGHT DRIZZLE': 'رذاذ خفيف', 'DRIZZLE': 'رذاذ', 'HEAVY DRIZZLE': 'رذاذ كثيف',
    'FREEZING DRIZZLE': 'رذاذ متجمد', 'LIGHT RAIN': 'مطر خفيف', 'RAIN': 'مطر',
    'HEAVY RAIN': 'مطر غزير', 'FREEZING RAIN': 'مطر متجمد', 'LIGHT SNOW': 'ثلج خفيف',
    'SNOW': 'ثلج', 'HEAVY SNOW': 'ثلج كثيف', 'SNOW GRAINS': 'حبيبات ثلج',
    'RAIN SHOWERS': 'زخات مطر', 'HEAVY SHOWERS': 'زخات غزيرة',
    'SNOW SHOWERS': 'زخات ثلج', 'THUNDERSTORM': 'عاصفة رعدية', 'UNKNOWN': 'غير معروف'
  };

  EYB.widgets.register({
    id: 'weather',
    name: 'Weather',
    interval: 60000,
    update: function (el, api) {
      var ar = api.options.labelLang === 'ar';
      el.classList.toggle('ar', ar);
      var w = api.weather();
      var place = (w && w.place) || (api.location() && api.location().label) || '--';

      if (!w) {
        api.paint(el, {
          title: ar ? 'الطقس' : 'WEATHER',
          right: place,
          value: '--',
          sub: ar ? 'لا يوجد اتصال' : 'NO DATA'
        });
        return;
      }

      var label = ar ? (AR[w.label] || w.label) : w.label;
      api.paint(el, {
        title: ar ? 'الطقس' : 'WEATHER',
        right: place,
        value: w.temp,
        unit: w.unit,
        sub: label + (w.stale ? (ar ? ' (قديم)' : ' (OLD)') : '')
      });
    }
  });
})();
