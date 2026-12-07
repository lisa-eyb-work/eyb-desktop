/* Hijri date - today's date on the Umm al-Qura calendar, offline. */
(function () {
  EYB.widgets.register({
    id: 'hijri',
    name: 'Hijri date',
    interval: 60000,
    update: function (el, api) {
      var ar = api.options.labelLang === 'ar';
      el.classList.toggle('ar', ar);
      var h = api.hijri();
      if (!h) {
        api.paint(el, { title: ar ? 'هجري' : 'HIJRI', value: '--', sub: ar ? 'غير متاح' : 'UNAVAILABLE' });
        return;
      }
      api.paint(el, {
        title: ar ? 'هجري' : 'HIJRI',
        right: h.year + (ar ? ' هـ' : ' AH'),
        value: h.day,
        sub: ar ? h.monthNameAr : h.monthName
      });
    }
  });
})();
