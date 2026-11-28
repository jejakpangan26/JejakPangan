// Perintah bersama untuk semua spec.

// Buka halaman tanpa splash screen. Splash tampil sekali per sesi selama
// ~1,8 detik dan menutupi halaman (Frontend/src/components/splash/splashSesi.js).
Cypress.Commands.add('kunjungi', (url) => {
  cy.visit(url, {
    onBeforeLoad(win) {
      win.sessionStorage.setItem('jp-splash-tampil', '1');
    },
  });
});

// Login Admin Sistem lewat tab Nomor HP.
Cypress.Commands.add('masukAdmin', (pin = Cypress.env('ADMIN_PIN')) => {
  cy.kunjungi('/login');
  cy.contains('[role="tab"]', 'Nomor HP').click();
  cy.get('#phone').type(Cypress.env('ADMIN_PHONE'));
  cy.get('#pin').type(pin, { log: false });
  cy.contains('button[type="submit"]', 'Masuk').click();
});
