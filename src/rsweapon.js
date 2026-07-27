// PLASMA LANCE — tanımı RaidenScript'te olan silah.
//
// Motor JavaScript kalıyor. Buradan geçen tek şey İÇERİK: silahın sayıları ve
// ateş yelpazesi scripts/plazma.rai içinde. Bu dosya sadece köprü.
//
// TASARIM KURALI: her şey iyimser değil SAVUNMACI. WASM yüklenmezse, betik
// hata verirse ya da tarayıcı wasm istisnalarını desteklemiyorsa oyun
// ETKİLENMEZ — silah eklenmez, motorun kendi ateş yolu çalışmaya devam eder.
// Yayınlanmış bir oyuna dokunuyoruz; bozulmaması eklenmesinden önemli.

(function () {
  'use strict';

  const SCRIPT_URL = 'scripts/plazma.rai';
  const TYPE_KEY = 'plasma';

  window.RSWeapon = { ready: false, vm: null, fire: null, hata: null };

  // Betik game.mermiUret çağırdığında hangi geri çağrının çalışacağı. Ateş
  // anında kuruluyor: motor mermiyi kendi üretiyor, betik sadece AÇILARI söylüyor.
  let mermiAlici = null;

  function boot() {
    if (typeof WEAPON_TYPES === 'undefined' || typeof RaidenScriptHost === 'undefined') {
      window.RSWeapon.hata = 'gamedata.js veya rs-host.js yüklenmemiş';
      return;
    }

    fetch(SCRIPT_URL)
      .then(function (r) {
        if (!r.ok) throw new Error(SCRIPT_URL + ' okunamadı (HTTP ' + r.status + ')');
        return r.text();
      })
      .then(function (kaynak) {
        return RaidenScriptHost.create().then(function (RS) {
          const vm = RS.open({
            game: {
              // Betikten gelen tek host çağrısı. Açıyı alır, motora iletir.
              mermiUret: function (aci) {
                if (mermiAlici) mermiAlici(aci);
                return 0;
              }
            }
          });
          vm.eval(kaynak, 'plazma.rai');

          // Silahın sayıları betikten geliyor. Buradan sonrası oyunun kendi
          // işi: nadirlik, seviye, reforge, evrim hepsi WEAPON_TYPES üzerinden
          // zaten çalışıyor — tek bir satır bile değişmedi.
          WEAPON_TYPES[TYPE_KEY] = {
            name: 'PLASMA LANCE',
            price: vm.call('fiyat'),
            damage: vm.call('hasar'),
            fireRate: vm.call('atesHizi'),
            bulletSpeed: vm.call('mermiHizi'),
            count: vm.call('mermiSayisi'),
            spread: vm.call('sacilma'),
            // Mevcut dokular yeniden kullanılıyor: yeni varlık üretmek bu
            // adımın işi değil, eksik doku da anında çökme demek.
            bulletKey: 'b_railgun',
            iconKey: 'icon_railgun',
            rs: true                     // GameScene bu bayrağa bakıyor
          };

          window.RSWeapon.vm = vm;
          window.RSWeapon.fire = function (aci, alici) {
            mermiAlici = alici;
            try {
              vm.call('ates', [aci]);
            } finally {
              mermiAlici = null;
            }
          };
          window.RSWeapon.ready = true;
          console.log('RaidenScript: PLASMA LANCE yüklendi', WEAPON_TYPES[TYPE_KEY]);
        });
      })
      .catch(function (e) {
        window.RSWeapon.hata = String(e && e.message ? e.message : e);
        console.warn('RaidenScript yüklenemedi — PLASMA LANCE devre dışı: ' +
                     window.RSWeapon.hata);
      });
  }

  boot();
})();
