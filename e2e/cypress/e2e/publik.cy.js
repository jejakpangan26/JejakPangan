// Halaman yang bisa dibuka tanpa login: tidak mengubah data apa pun.

describe('Halaman publik', () => {
  it('API dan database berjalan', () => {
    cy.request('/api/v1/health').its('body.data.database').should('eq', 'up');
  });

  it('landing page tampil', () => {
    cy.kunjungi('/');
    cy.contains('JejakPangan').should('be.visible');
    cy.contains('Cara Kerja').should('be.visible');
  });

  it('kode QR yang tidak terdaftar dijelaskan, bukan halaman rusak', () => {
    cy.kunjungi('/verify/999999');
    cy.contains('Kode QR ini tidak terdaftar di sistem JejakPangan').should('be.visible');
  });

  it('halaman login menampilkan dua cara masuk', () => {
    cy.kunjungi('/login');
    cy.contains('[role="tab"]', 'Nomor HP').should('be.visible');
    cy.contains('[role="tab"]', 'Wallet Admin Pabrik').should('be.visible');
  });

  it('halaman login mengarahkan Admin Pabrik ke pendaftaran', () => {
    cy.kunjungi('/login');
    cy.contains('a', 'Daftar di sini').click();
    cy.location('pathname').should('eq', '/daftar');
    cy.contains('h1', 'Daftar Admin Pabrik').should('be.visible');
    cy.get('#millName').should('be.visible');
  });

  it('halaman masuk admin hanya menampilkan nomor HP', () => {
    cy.kunjungi('/admin/masuk');
    cy.contains('h1', 'Masuk Admin JejakPangan').should('be.visible');
    cy.contains('[role="tab"]', 'Wallet Admin Pabrik').should('not.exist');
  });
});
