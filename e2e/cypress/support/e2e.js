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

// Login Admin Sistem lewat tab Nomor HP. `pinLain` untuk menguji PIN salah.
// Cypress 16 menghapus Cypress.env(); nilai sensitif dibaca lewat cy.env().
Cypress.Commands.add('masukAdmin', (pinLain) => {
  cy.env(['ADMIN_PHONE', 'ADMIN_PIN']).then(({ ADMIN_PHONE, ADMIN_PIN }) => {
    cy.kunjungi('/login');
    cy.contains('[role="tab"]', 'Nomor HP').click();
    cy.get('#phone').type(ADMIN_PHONE);
    cy.get('#pin').type(pinLain ?? ADMIN_PIN, { log: false });
    cy.contains('button[type="submit"]', 'Masuk').click();
  });
});
